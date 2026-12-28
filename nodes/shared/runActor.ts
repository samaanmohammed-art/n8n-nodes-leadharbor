import type { IDataObject, IExecuteFunctions, INodeExecutionData, IHttpRequestOptions } from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

export const CREDENTIAL = 'leadHarborApifyApi';

const API = 'https://api.apify.com/v2';
const RUNS_PAGE = 'https://console.apify.com/actors/runs';
const PAGE_SIZE = 1000;
const READ_ATTEMPTS = 6;
const ACTIVE = new Set(['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING']);

interface ActorRun {
	id: string;
	actId: string;
	status: string;
	statusMessage?: string;
	defaultDatasetId: string;
}

/**
 * Starts an Apify Actor, waits until the run has ended and returns all its dataset items.
 * The wait uses Apify's long polling (waitForFinish, 60 s per call), so a run may take longer
 * than the 300 s that Apify's run-sync endpoints allow.
 */
export async function runActor(
	ctx: IExecuteFunctions,
	actorId: string,
	input: IDataObject,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const minutes = ctx.getNodeParameter('runTimeLimit', itemIndex, 30) as number;
	const request = async (options: IHttpRequestOptions): Promise<unknown> =>
		await ctx.helpers.httpRequestWithAuthentication.call(ctx, CREDENTIAL, {
			json: true,
			timeout: 90_000,
			...options,
		});

	// Starting a run costs money, so this call is never repeated.
	let run: ActorRun;
	try {
		({ data: run } = (await request({
			method: 'POST',
			url: `${API}/acts/${actorId}/runs`,
			qs: { timeout: Math.round(minutes * 60) },
			body: input,
		})) as { data: ActorRun });
	} catch (error) {
		const failure = new NodeApiError(ctx.getNode(), error as never, { itemIndex });
		if (isRefusal(failure)) throw failure;
		// A timeout or a server error does not tell whether Apify started the run.
		throw new NodeOperationError(
			ctx.getNode(),
			`Apify did not confirm the start (${reason(failure)}). A run may have started and be billed: check ${RUNS_PAGE} before you run this again`,
			{ itemIndex },
		);
	}
	const runUrl = `https://console.apify.com/actors/${run.actId}/runs/${run.id}`;
	const runId = run.id;
	// When the n8n execution is cancelled, the paid run stops too.
	const abortRun = () => {
		void request({ method: 'POST', url: `${API}/actor-runs/${runId}/abort` }).catch(() => undefined);
	};
	ctx.onExecutionCancellation(abortRun);
	// Cancelled while the start call was still open: the handler above came too late to be called.
	if (ctx.getExecutionCancelSignal()?.aborted) abortRun();
	// Reads are free and safe to repeat: a short network fault must not lose a run that is being paid for.
	const read = async (options: IHttpRequestOptions): Promise<unknown> => {
		for (let attempt = 1; ; attempt++) {
			try {
				return await request({ method: 'GET', ...options });
			} catch (error) {
				const failure = new NodeApiError(ctx.getNode(), error as never, { itemIndex });
				if (isRefusal(failure) || attempt === READ_ATTEMPTS) {
					throw new NodeOperationError(
						ctx.getNode(),
						`Apify could not be read (${reason(failure)}). The run was started and may still be going, its rows are in Apify: ${runUrl}`,
						{ itemIndex },
					);
				}
				await sleep(1000 * 2 ** attempt);
			}
		}
	};
	// Apify ends the run at the time limit; the extra minutes only guard against waiting forever.
	const giveUpAt = Date.now() + (minutes + 5) * 60_000;
	while (ACTIVE.has(run.status) && Date.now() < giveUpAt) {
		({ data: run } = (await read({
			url: `${API}/actor-runs/${run.id}`,
			qs: { waitForFinish: 60 },
		})) as { data: ActorRun });
	}
	if (ACTIVE.has(run.status)) {
		throw new NodeOperationError(ctx.getNode(), `The Apify run did not end within its time limit. Check it here: ${runUrl}`, { itemIndex });
	}
	if (run.status !== 'SUCCEEDED') {
		throw new NodeOperationError(ctx.getNode(), `The Apify run ended as ${run.status}. Rows it saved before that are in Apify: ${runUrl}`, {
			itemIndex,
			description: run.statusMessage,
		});
	}
	if (/stopped (early|before|at)|time limit|max(imum)? (cost|charge)|refused|pages early/i.test(run.statusMessage ?? '')) {
		ctx.addExecutionHints({ message: `Apify: ${run.statusMessage}`, type: 'warning', location: 'outputPane' });
	}

	const rows: IDataObject[] = [];
	for (;;) {
		const page = await read({
			url: `${API}/datasets/${run.defaultDatasetId}/items`,
			qs: { skipHidden: true, format: 'json', offset: rows.length, limit: PAGE_SIZE },
		});
		if (!Array.isArray(page)) {
			throw new NodeOperationError(ctx.getNode(), 'Apify did not return a list of results', { itemIndex });
		}
		rows.push(...(page as IDataObject[]));
		if (page.length < PAGE_SIZE) break;
	}
	return rows.map((json) => ({ json, pairedItem: { item: itemIndex } }));
}

/** True when Apify clearly said no (a 4xx other than a timeout or a rate limit), so nothing was started and a retry is useless. */
function isRefusal(failure: NodeApiError): boolean {
	const code = Number(failure.httpCode);
	return code >= 400 && code < 500 && code !== 408 && code !== 429;
}

/** Short cause of a fault. n8n's own texts, which it also puts in place of codes such as ETIMEDOUT, advise a retry: here that would start and bill a second run. */
function reason(failure: NodeApiError): string {
	return Number(failure.httpCode) ? `HTTP ${failure.httpCode}` : 'no answer';
}

/** Reads a text field that must not be empty: an empty one could make the Actor fall back to its own default search. */
export function requiredText(ctx: IExecuteFunctions, name: string, label: string, itemIndex: number): string {
	const value = String(ctx.getNodeParameter(name, itemIndex, '') ?? '').trim();
	if (!toList(value).length) {
		throw new NodeOperationError(ctx.getNode(), `${label} is empty, so no Apify run was started`, { itemIndex });
	}
	return value;
}

/** Splits a comma or newline separated string into a clean list. */
export function toList(value: string): string[] {
	return value
		.split(/[\n,]/)
		.map((v) => v.trim())
		.filter((v) => v.length > 0);
}

export const runTimeLimitProperty = {
	displayName: 'Run Time Limit (Minutes)',
	name: 'runTimeLimit',
	type: 'number' as const,
	default: 30,
	typeOptions: { minValue: 5, maxValue: 60 },
	description:
		'Apify stops the run after this time. Close to the limit the Actor ends by itself and returns the rows it has.',
};

export async function executeEach(
	ctx: IExecuteFunctions,
	actorId: string,
	buildInput: (index: number) => IDataObject,
): Promise<INodeExecutionData[][]> {
	const items = ctx.getInputData();
	const out: INodeExecutionData[] = [];
	for (let i = 0; i < items.length; i++) {
		// Every item is a paid run of its own: none may start after a cancel.
		if (ctx.getExecutionCancelSignal()?.aborted) break;
		try {
			out.push(...(await runActor(ctx, actorId, buildInput(i), i)));
		} catch (error) {
			if (ctx.continueOnFail()) {
				out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
				continue;
			}
			const earlier = i > 0 ? `. The runs of the ${i} item(s) before it are done and billed, their rows are in Apify: ${RUNS_PAGE}` : '';
			throw new NodeOperationError(ctx.getNode(), `${(error as Error).message}${earlier}`, {
				itemIndex: i,
				description: (error as NodeOperationError).description ?? undefined,
			});
		}
	}
	return [out];
}
