import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { CREDENTIAL, executeEach, toList, requiredText, runTimeLimitProperty } from '../shared/runActor';

const ACTOR_ID = 'leadharbor~google-maps-verified-email-scraper';

export class GoogleMapsEmailExtractor implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Google Maps Email Extractor',
		name: 'googleMapsEmailExtractor',
		icon: { light: 'file:leadharbor.svg', dark: 'file:leadharbor.dark.svg' },
		group: ['input'],
		version: [1],
		subtitle: '={{$parameter["mode"] === "dataset" ? "Enrich dataset" : $parameter["searchTerms"] + " in " + $parameter["location"]}}',
		description:
			'Find local businesses on Google Maps and get MX-checked emails, owners, phones and socials (Apify Actor by LeadHarbor)',
		defaults: { name: 'Google Maps Email Extractor' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: CREDENTIAL, required: true }],
		properties: [
			{
				displayName: 'Mode',
				name: 'mode',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Search Google Maps', value: 'search', description: 'Find businesses by type and city' },
					{
						name: 'Enrich a Google Maps Dataset',
						value: 'dataset',
						description: 'Add emails to a dataset from any Google Maps scraper run, with no second Maps bill',
					},
				],
				default: 'search',
			},
			{
				displayName: 'Business Types',
				name: 'searchTerms',
				type: 'string',
				default: 'dentist',
				required: true,
				displayOptions: { show: { mode: ['search'] } },
				description: 'One or more business types, separated by commas, e.g. dentist, law firm',
			},
			{
				displayName: 'Location',
				name: 'location',
				type: 'string',
				default: 'Austin, TX',
				required: true,
				displayOptions: { show: { mode: ['search'] } },
				description: 'City or area, e.g. "New York, NY" or "London, UK"',
			},
			{
				displayName: 'Businesses to Check per Business Type',
				name: 'maxResults',
				required: true,
				type: 'number',
				default: 20,
				typeOptions: { minValue: 1, maxValue: 1000 },
				displayOptions: { show: { mode: ['search'] } },
				description: 'How many places to look at. Not all publish an email, so you get fewer rows than this.',
			},
			{
				displayName: 'Dataset ID',
				name: 'placesDatasetId',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { mode: ['dataset'] } },
				description: 'Default dataset ID of a finished Google Maps scraper run (rows need a website field)',
			},
			{
				displayName: 'Only Rows With Email',
				name: 'onlyWithEmail',
				required: true,
				type: 'boolean',
				default: true,
				description: 'Whether to drop businesses with no email. Only delivered rows are billed.',
			},
			{
				displayName: 'Check Emails (MX Lookup)',
				name: 'verifyEmails',
				required: true,
				type: 'boolean',
				default: true,
				description: 'Whether to tag each email valid, risky-role or invalid (domain-level check)',
			},
			runTimeLimitProperty,
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		return executeEach(this, ACTOR_ID, (i) => {
			const mode = this.getNodeParameter('mode', i) as string;
			const input: IDataObject = {
				onlyWithEmail: this.getNodeParameter('onlyWithEmail', i) as boolean,
				verifyEmails: this.getNodeParameter('verifyEmails', i) as boolean,
			};
			if (mode === 'dataset') {
				input.placesDatasetId = requiredText(this, 'placesDatasetId', 'Dataset ID', i);
			} else {
				input.searchTerms = toList(requiredText(this, 'searchTerms', 'Business types', i));
				input.location = requiredText(this, 'location', 'Location', i);
				input.maxResults = this.getNodeParameter('maxResults', i) as number;
			}
			return input;
		});
	}
}
