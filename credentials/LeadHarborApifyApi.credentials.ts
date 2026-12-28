import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class LeadHarborApifyApi implements ICredentialType {
	name = 'leadHarborApifyApi';

	displayName = 'LeadHarbor (Apify) API';

	documentationUrl = 'https://docs.apify.com/platform/integrations/api#api-token';

	icon = { light: 'file:../nodes/shared/leadharbor.svg', dark: 'file:../nodes/shared/leadharbor.svg' } as const;

	properties: INodeProperties[] = [
		{
			displayName: 'Apify API Token',
			name: 'apiToken',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Your personal Apify API token. Apify Console > Settings > API & Integrations. New Apify accounts get free monthly credit.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiToken}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.apify.com',
			url: '/v2/users/me',
		},
	};
}
