import type {
	IAuthenticateGeneric,
	IAuthenticateRuleResponseCode,
	IAuthenticateRuleResponseSuccessBody,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
	Icon,
} from 'n8n-workflow';

const API_ROOT_HINT =
	"Use the API address: http://127.0.0.1:3456 on the same machine (n8n in Docker Desktop: http://host.docker.internal:3456), the server's public address (e.g. https://socialmate.example.com), or your named-tunnel hostname (Pro)";

/**
 * Rules for the credential "Test" button.
 *
 * n8n FAILS the test when `get(body, key) === value` (responseSuccessBody) or
 * when the error status equals `value` (responseCode). `value: undefined` on
 * `data.app` therefore rejects every 2xx answer without the SocialMate
 * handshake field — an HTML page (the /admin console, n8n's own UI, a captive
 * portal), a string, or another API. Only `/v1/capabilities` of a real
 * SocialMate server (v1.1 `{ data }` envelope) answers `data.app`.
 */
const responseCodeRules: IAuthenticateRuleResponseCode[] = [
	{
		type: 'responseCode',
		properties: {
			value: 401,
			message:
				'Authorization failed — SocialMate rejected the API key. Generate a key in SocialMate → API & Integrations.',
		},
	},
	{
		type: 'responseCode',
		properties: {
			value: 403,
			message:
				'SocialMate refused this API key (403). Check the key in SocialMate → API & Integrations, or that no proxy / Cloudflare Access blocks n8n.',
		},
	},
	{
		type: 'responseCode',
		properties: {
			value: 404,
			message: `Not found (404) — the Server URL is not the API root. Remove /v1 or /admin from the end (the node adds /v1 to every call). ${API_ROOT_HINT}.`,
		},
	},
];

const bodyRules: IAuthenticateRuleResponseSuccessBody[] = [
	{
		type: 'responseSuccessBody',
		properties: {
			key: 'data.app',
			value: undefined,
			message: `This URL answered, but it is not a SocialMate server (no SocialMate handshake). ${API_ROOT_HINT} — not the /admin console or n8n's own address.`,
		},
	},
];

/**
 * SocialMate API credential.
 *
 * Connects n8n to a self-hosted SocialMate desktop server over its local HTTP
 * API (default `http://127.0.0.1:3456`; for remote reach, a server install's
 * public address or a desktop app's named-tunnel hostname (Pro)). Authentication is a single API key sent in the `x-api-key` header.
 *
 * The API key carries its own **account scope** (This account / Selected / All),
 * set when the connection is created in the app. The node never needs a
 * "default account": each operation's Account dropdown is populated only with
 * the accounts the key allows, and auto-resolves when the key is bound to one.
 */
export class SocialMateApi implements ICredentialType {
	name = 'socialMateApi';

	displayName = 'SocialMate API';

	// Shown in the credentials list. Both SVGs ship next to this file in dist
	// (see gulpfile `build:icons`). Without them n8n renders a generic "?" tile.
	icon: Icon = { light: 'file:socialmate.svg', dark: 'file:socialmate.dark.svg' };

	documentationUrl = 'https://socialmate.app/docs';

	properties: INodeProperties[] = [
		{
			displayName: 'Server URL',
			name: 'baseUrl',
			type: 'string',
			default: 'http://127.0.0.1:3456',
			placeholder: 'https://api.your-domain.com',
			required: true,
			description:
				'Base URL of your SocialMate server — the API address, without /v1 or /admin. Only stable URLs are supported: use http://127.0.0.1:3456 when n8n runs on the SAME machine as SocialMate. n8n in Docker on the same machine: the desktop app listens on this computer only (127.0.0.1), and inside a container 127.0.0.1 is the container itself — with Docker Desktop (any OS) use http://host.docker.internal:3456; with Docker Engine on Linux run the n8n container with --network host and keep http://127.0.0.1:3456. For n8n Cloud or another machine, use a SocialMate server\'s PUBLIC ADDRESS (its domain or SOCIALMATE_PUBLIC_URL — any tier) or a desktop app\'s NAMED-TUNNEL hostname (Pro). Quick/ephemeral tunnels (*.trycloudflare.com) are NOT supported — their URL rotates on every restart and breaks the saved connection. Do not include a trailing slash. Find this in SocialMate → API & Integrations → n8n → New connection.',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'API key from the SocialMate connection wizard (API & Integrations → n8n → New connection). The key itself defines which WhatsApp accounts you can use — This account, Selected, or All accounts. On each operation the Account dropdown lists only the accounts this key allows (auto-selected when the key is bound to a single account), so there is nothing else to configure here.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'x-api-key': '={{$credentials.apiKey}}',
			},
		},
	};

	// GET /v1/capabilities — the SocialMate integration handshake (`read` scope,
	// any tier). The base URL is normalised like `normalizeBaseUrl()`: trimmed,
	// https:// assumed when no scheme is given, trailing slashes dropped. The
	// rules make the test pass ONLY for a real SocialMate server with a valid key
	// (see `bodyRules`). Address hints that need code (Docker loopback, https on a
	// plain-HTTP port, quick tunnels, a WAF/proxy page) are given at run time by
	// GenericFunctions; a key without admin scope surfaces when the Trigger
	// registers its webhook.
	test: ICredentialTestRequest = {
		request: {
			baseURL:
				'={{ (/^https?:\\/\\//i.test(String($credentials.baseUrl).trim()) ? "" : "https://") + String($credentials.baseUrl).trim().replace(/\\/+$/, "") }}',
			url: '/v1/capabilities',
			method: 'GET',
			headers: { Accept: 'application/json' },
		},
		// n8n types `rules` as one rule kind per array; the tester reads both kinds
		// from a single array (responseCode on the error path, responseSuccessBody on 2xx).
		rules: [...responseCodeRules, ...bodyRules] as unknown as IAuthenticateRuleResponseCode[],
	};
}
