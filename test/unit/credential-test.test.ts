import { describe, it, expect } from 'vitest';
import type {
	IAuthenticateRuleResponseCode,
	IAuthenticateRuleResponseSuccessBody,
	ICredentialTestRequest,
} from 'n8n-workflow';
import { SocialMate } from '../../nodes/SocialMate/SocialMate.node';
import { SocialMateTrigger } from '../../nodes/SocialMateTrigger/SocialMateTrigger.node';
import { SocialMateApi } from '../../credentials/SocialMateApi.credentials';

type Rule = IAuthenticateRuleResponseCode | IAuthenticateRuleResponseSuccessBody;

const cred = new SocialMateApi();
const test = cred.test as ICredentialTestRequest;
const rules = (test.rules ?? []) as Rule[];

function get(obj: unknown, path: string): unknown {
	return path.split('.').reduce<unknown>((o, k) => (o != null && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);
}

/**
 * Mirrors n8n's CredentialsTester (packages/cli credentials-tester.service):
 * a non-2xx fails with the first matching responseCode rule (else a generic
 * status message); a 2xx fails with the first responseSuccessBody rule whose
 * `get(body, key) === value`; otherwise OK.
 */
function verdict(status: number, body: unknown): { status: 'OK' | 'Error'; message: string } {
	if (status < 200 || status > 299) {
		const hit = rules.find((r): r is IAuthenticateRuleResponseCode => r.type === 'responseCode' && r.properties.value === status);
		return { status: 'Error', message: hit?.properties.message ?? `Received HTTP status code: ${status}` };
	}
	for (const r of rules) {
		if (r.type === 'responseSuccessBody' && get(body, r.properties.key) === r.properties.value) {
			return { status: 'Error', message: r.properties.message };
		}
	}
	return { status: 'OK', message: 'Connection successful!' };
}

/** Evaluates the baseURL expression body as plain JS (n8n's evaluator runs the same JS). */
function baseUrlFor(raw: string): string {
	const expr = String(test.request.baseURL);
	expect(expr.startsWith('={{') && expr.endsWith('}}')).toBe(true);
	const body = expr.slice(3, -2);
	return new Function('$credentials', `return (${body});`)({ baseUrl: raw }) as string;
}

const CAPABILITIES = {
	data: {
		app: 'SocialMate',
		version: '3.0.0',
		tier: 'free',
		features: { localMessageCache: false },
		tools: [{ name: 'send_text', available: true }],
	},
};

describe('credential Test — declarative, requires a real SocialMate handshake', () => {
	it('calls GET /v1/capabilities, authenticated by the credential (x-api-key)', () => {
		expect(test.request.url).toBe('/v1/capabilities');
		expect(test.request.method ?? 'GET').toBe('GET');
		expect(cred.authenticate.properties.headers?.['x-api-key']).toBe('={{$credentials.apiKey}}');
	});

	it('normalises the Server URL like normalizeBaseUrl (trim, https:// assumed, trailing slashes dropped)', () => {
		expect(baseUrlFor('http://127.0.0.1:3456')).toBe('http://127.0.0.1:3456');
		expect(baseUrlFor('  http://127.0.0.1:3456//  ')).toBe('http://127.0.0.1:3456');
		expect(baseUrlFor('HTTPS://api.example.com/')).toBe('HTTPS://api.example.com');
		expect(baseUrlFor('api.example.com')).toBe('https://api.example.com');
	});

	it('the body rule is a real `value: undefined` on data.app (not a missing key)', () => {
		const body = rules.find((r): r is IAuthenticateRuleResponseSuccessBody => r.type === 'responseSuccessBody');
		expect(body?.properties.key).toBe('data.app');
		expect(body && 'value' in body.properties).toBe(true);
		expect(body?.properties.value).toBeUndefined();
	});

	it('passes for the SocialMate capabilities envelope', () => {
		expect(verdict(200, CAPABILITIES).status).toBe('OK');
	});

	it.each([
		['an HTML page (n8n itself, the /admin console, any web server)', '<!DOCTYPE html><html></html>'],
		['an HTML page the routing node wrapped as { data }', { data: '<!DOCTYPE html>' }],
		['another JSON API', { data: { status: 'ok' } }],
		['an empty body', ''],
		['a pre-v1.1 flat (un-enveloped) answer', { app: 'SocialMate' }],
	])('fails for %s', (_label, body) => {
		const v = verdict(200, body);
		expect(v.status).toBe('Error');
		expect(v.message).toMatch(/not a SocialMate server/);
		expect(v.message).toMatch(/\/admin/);
	});

	it('maps a rejected key (401) to an authorization message', () => {
		const v = verdict(401, {});
		expect(v.status).toBe('Error');
		expect(v.message).toMatch(/Authorization failed/);
		expect(v.message).toMatch(/API & Integrations/);
	});

	it('maps 403 and 404 (a /v1 or /admin suffix) to specific messages', () => {
		expect(verdict(403, {}).message).toMatch(/refused this API key/);
		const nf = verdict(404, {});
		expect(nf.message).toMatch(/Remove \/v1 or \/admin/);
		expect(nf.message).toMatch(/host\.docker\.internal/);
	});

	it('is wired: nodes no longer use testedBy / methods.credentialTest; the credential carries the test', () => {
		for (const node of [new SocialMate(), new SocialMateTrigger()]) {
			const c = node.description.credentials?.find((x) => x.name === 'socialMateApi');
			expect(c).toBeDefined();
			expect(c?.testedBy).toBeUndefined();
			expect((node as unknown as { methods?: { credentialTest?: unknown } }).methods?.credentialTest).toBeUndefined();
		}
		expect(rules.length).toBeGreaterThanOrEqual(4);
	});

	it('every node and the credential use themed { light, dark } icons', () => {
		const themed = { light: 'file:socialmate.svg', dark: 'file:socialmate.dark.svg' };
		expect(new SocialMate().description.icon).toEqual(themed);
		expect(new SocialMateTrigger().description.icon).toEqual(themed);
		expect(cred.icon).toEqual(themed);
	});
});


describe('execute — a Server URL that is not the API root', () => {
	it('fails clearly instead of counting the characters of an HTML page as accounts', async () => {
		const params: Record<string, unknown> = { resource: 'message', operation: 'sendText', chatId: '15551234567', text: 'hi' };
		const ctx = {
			getInputData: () => [{ json: {} }],
			getNodeParameter: (name: string, _i: number, fallback?: unknown) => (name in params ? params[name] : fallback),
			getCredentials: async () => ({ baseUrl: 'http://127.0.0.1:3456/admin', apiKey: 'k' }),
			getNode: () => ({ id: 't', name: 'SocialMate', type: 'n8n-nodes-socialmate.socialMate', typeVersion: 1, position: [0, 0], parameters: {} }),
			continueOnFail: () => false,
			helpers: { httpRequestWithAuthentication: async () => '<!DOCTYPE html>'.padEnd(719, ' ') },
		};
		await expect(new SocialMate().execute.call(ctx as never)).rejects.toThrow(/did not return SocialMate JSON/);
	});
});

describe('execute — a foreign answer on GET /v1/accounts', () => {
	const foreign502 = { statusCode: 502, response: { statusCode: 502, body: '<html>502 Bad Gateway</html>' } };
	const node = () => ({ id: 't', name: 'SocialMate', type: 'n8n-nodes-socialmate.socialMate', typeVersion: 1, position: [0, 0], parameters: {} });
	function ctxFor(params: Record<string, unknown>, continueOnFail: boolean, items = 2) {
		const calls: string[] = [];
		return {
			calls,
			ctx: {
				getInputData: () => Array.from({ length: items }, () => ({ json: {} })),
				getNodeParameter: (name: string, _i: number, fallback?: unknown) => (name in params ? params[name] : fallback),
				getCredentials: async () => ({ baseUrl: 'https://sm.example.com', apiKey: 'k' }),
				getNode: node,
				continueOnFail: () => continueOnFail,
				helpers: {
					httpRequestWithAuthentication: async (_c: string, o: { url: string }) => {
						calls.push(o.url);
						if (o.url.endsWith('/v1/accounts')) throw foreign502;
						return { data: { app: 'SocialMate', tier: 'free' } };
					},
				},
			},
		};
	}

	it('with continueOnFail on, each item that needs an account becomes an error item instead of aborting the run', async () => {
		const { ctx } = ctxFor({ resource: 'message', operation: 'sendText', chatId: '15551234567', text: 'hi' }, true);
		const [out] = await new SocialMate().execute.call(ctx as never);
		expect(out).toHaveLength(2);
		for (const item of out) expect(String(item.json.error)).toMatch(/^SocialMate isn't reachable at https:\/\/sm\.example\.com \(HTTP 502\)/);
	});

	it('an operation that needs no account still runs', async () => {
		const { ctx, calls } = ctxFor({ resource: 'system', operation: 'getCapabilities' }, false, 1);
		const [out] = await new SocialMate().execute.call(ctx as never);
		expect(out).toHaveLength(1);
		expect(out[0].json.app).toBe('SocialMate');
		expect(calls.some((u) => u.endsWith('/v1/capabilities'))).toBe(true);
	});

	it('with continueOnFail off, an item that needs an account fails with the not-SocialMate message', async () => {
		const { ctx } = ctxFor({ resource: 'message', operation: 'sendText', chatId: '15551234567', text: 'hi' }, false);
		await expect(new SocialMate().execute.call(ctx as never)).rejects.toThrow(/isn't reachable at https:\/\/sm\.example\.com \(HTTP 502\)/);
	});
});
