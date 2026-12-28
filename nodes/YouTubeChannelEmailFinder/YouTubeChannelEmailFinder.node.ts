import type { IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { CREDENTIAL, executeEach, toList, requiredText, runTimeLimitProperty } from '../shared/runActor';

const ACTOR_ID = 'leadharbor~youtube-channel-contact-finder';

export class YouTubeChannelEmailFinder implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'YouTube Channel Email Finder',
		name: 'youTubeChannelEmailFinder',
		icon: { light: 'file:leadharbor.svg', dark: 'file:leadharbor.dark.svg' },
		group: ['input'],
		version: [1],
		subtitle: '={{$parameter["channels"]}}',
		description:
			'Get creator websites, socials and published emails from public YouTube About pages, no login (Apify Actor by LeadHarbor)',
		defaults: { name: 'YouTube Channel Email Finder' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: CREDENTIAL, required: true }],
		properties: [
			{
				displayName: 'Channels',
				name: 'channels',
				type: 'string',
				default: '@mkbhd',
				required: true,
				description:
					'Channel handles or links, separated by commas or new lines (max 200 per run), e.g. @mkbhd, https://www.youtube.com/@veritasium',
			},
			runTimeLimitProperty,
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		return executeEach(this, ACTOR_ID, (i) => {
			const channels = toList(requiredText(this, 'channels', 'Channels', i));
			if (channels.length > 200) {
				throw new NodeOperationError(this.getNode(), `${channels.length} channels given, the maximum is 200 per run`, {
					itemIndex: i,
					description: 'Split the list into smaller batches.',
				});
			}
			return { channels };
		});
	}
}
