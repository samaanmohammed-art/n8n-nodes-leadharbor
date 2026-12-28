import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { CREDENTIAL, executeEach, toList, requiredText, runTimeLimitProperty } from '../shared/runActor';

const ACTOR_ID = 'leadharbor~linkedin-jobs-scraper';

export class LinkedInJobsScraper implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'LinkedIn Jobs Scraper',
		name: 'linkedInJobsScraper',
		icon: { light: 'file:leadharbor.svg', dark: 'file:leadharbor.dark.svg' },
		group: ['input'],
		version: [1],
		subtitle: '={{$parameter["keywords"] + " in " + $parameter["location"]}}',
		description:
			'Get public LinkedIn job postings with no login. Filtered-out jobs are free (Apify Actor by LeadHarbor)',
		defaults: { name: 'LinkedIn Jobs Scraper' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: CREDENTIAL, required: true }],
		properties: [
			{
				displayName: 'Keywords',
				name: 'keywords',
				type: 'string',
				default: 'software engineer',
				required: true,
				description: 'Job search terms, separated by commas',
			},
			{
				displayName: 'Location',
				name: 'location',
				required: true,
				type: 'string',
				default: 'New York, United States',
				description: 'City, state or country as typed in LinkedIn jobs search',
			},
			{
				displayName: 'Max Jobs per Keyword',
				name: 'maxJobsPerKeyword',
				required: true,
				type: 'number',
				default: 100,
				typeOptions: { minValue: 1, maxValue: 1000 },
			},
			{
				displayName: 'Date Posted',
				name: 'datePosted',
				required: true,
				type: 'options',
				options: [
					{ name: 'Any Time', value: 'any' },
					{ name: 'Past 24 Hours', value: 'day' },
					{ name: 'Past Week', value: 'week' },
					{ name: 'Past Month', value: 'month' },
				],
				default: 'week',
			},
			{
				displayName: 'Workplace Type',
				name: 'remote',
				required: true,
				type: 'options',
				options: [
					{ name: 'Any', value: 'any' },
					{ name: 'On-Site', value: 'onsite' },
					{ name: 'Remote', value: 'remote' },
					{ name: 'Hybrid', value: 'hybrid' },
				],
				default: 'any',
				description:
					'LinkedIn itself no longer filters on this, so the Actor reads each job page and drops jobs whose text does not fit (free). Jobs that do not say are kept.',
			},
			{
				displayName: 'Additional Options',
				name: 'additional',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Add Company Data',
						name: 'enrichCompany',
						type: 'boolean',
						default: false,
						description: 'Whether to add industry, size, website and headquarters of each company (no extra charge)',
					},
					{
						displayName: 'Drop Staffing Agencies',
						name: 'removeAgencies',
						type: 'boolean',
						default: false,
						description: 'Whether to remove jobs posted by recruiting or staffing agencies (guessed from the name)',
					},
					{
						displayName: 'Fetch Job Details',
						name: 'fetchDetails',
						type: 'boolean',
						default: false,
						description: 'Whether to add full description, seniority and applicant count (extra charge per job)',
					},
					{
						displayName: 'New Jobs Memory Name',
						name: 'incrementalKey',
						type: 'string',
						default: '',
						description:
							'Used with Only Jobs Not Received Before: which jobs count as received. Empty means one memory per workflow.',
					},
					{
						displayName: 'Only Jobs Not Received Before',
						name: 'onlyNewJobs',
						type: 'boolean',
						default: false,
						description: 'Whether to return only new jobs on scheduled runs (already delivered jobs are not charged)',
					},
					{
						displayName: 'Stop After Total Jobs',
						name: 'maxJobsTotal',
						type: 'number',
						default: 0,
						description: 'Safety cap across all keywords. 0 means no cap.',
					},
					{
						displayName: 'Title Must Include',
						name: 'titleInclude',
						type: 'string',
						default: '',
						description: 'Comma-separated words; jobs removed here are not charged',
					},
					{
						displayName: 'Title Must Not Include',
						name: 'titleExclude',
						type: 'string',
						default: '',
						description: 'Comma-separated words, e.g. intern, sales',
					},
				],
			},
			runTimeLimitProperty,
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		return executeEach(this, ACTOR_ID, (i) => {
			const extra = this.getNodeParameter('additional', i, {}) as IDataObject;
			const input: IDataObject = {
				keywords: toList(requiredText(this, 'keywords', 'Keywords', i)),
				location: requiredText(this, 'location', 'Location', i),
				maxJobsPerKeyword: this.getNodeParameter('maxJobsPerKeyword', i) as number,
				datePosted: this.getNodeParameter('datePosted', i) as string,
				remote: this.getNodeParameter('remote', i) as string,
			};
			for (const [key, value] of Object.entries(extra)) {
				if (key === 'titleInclude' || key === 'titleExclude') {
					const list = toList(String(value));
					if (list.length) input[key] = list;
				} else if (key !== 'incrementalKey') {
					input[key] = value;
				}
			}
			if (input.remote !== 'any') input.strictFilters = true;
			if (input.onlyNewJobs) {
				input.incrementalKey = extra.incrementalKey || `n8n-${this.getWorkflow().id ?? 'default'}`;
			}
			return input;
		});
	}
}
