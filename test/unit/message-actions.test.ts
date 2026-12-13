import { describe, it, expect } from 'vitest';
import type { IHttpRequestOptions } from 'n8n-workflow';
import { SocialMate } from '../../nodes/SocialMate/SocialMate.node';

/**
 * Wire shapes for the 3.2.0 message actions (Edit, Delete for Everyone,
 * Pin / Unpin), the Event and Product send kinds, the Link Preview opt-out and
 * Contact → Get WhatsApp Profile — what the app's api-server.ts routes accept.
 */
interface Recorded {
	method: string;
	path: string;
	body?: Record<string, unknown>;
}

async function run(params: Record<string, unknown>): Promise<Recorded[]> {
	const calls: Recorded[] = [];
	const ctx = {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string, _i: number, fallback?: unknown) => (name in params ? params[name] : fallback),
		getCredentials: async () => ({ baseUrl: 'http://127.0.0.1:1', apiKey: 'k' }),
		getNode: () => ({ id: 't', name: 'SocialMate', type: 'n8n-nodes-socialmate.socialMate', typeVersion: 1, position: [0, 0], parameters: {} }),
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (_cred: string, o: IHttpRequestOptions) => {
				const path = new URL(o.url as string).pathname;
				if (path === '/v1/accounts') return { data: [{ id: 'acc1' }] };
				calls.push({ method: o.method as string, path, ...(o.body ? { body: o.body as Record<string, unknown> } : {}) });
				return { ok: true };
			},
		},
	};
	await new SocialMate().execute.call(ctx as never);
	return calls;
}

describe('Message actions → wire shapes', () => {
	it('Edit posts {chatId, text} to …/:messageId/edit', async () => {
		expect(await run({ resource: 'message', operation: 'edit', chatId: '+1 555 123 0001', messageId: 'm 1', text: 'Ships Tuesday.' })).toEqual([
			{ method: 'POST', path: '/v1/accounts/acc1/messages/m%201/edit', body: { chatId: '15551230001', text: 'Ships Tuesday.' } },
		]);
	});

	it('Delete for Everyone posts {chatId} to …/revoke', async () => {
		expect(await run({ resource: 'message', operation: 'revoke', chatId: '15551230001', messageId: 'm1' })).toEqual([
			{ method: 'POST', path: '/v1/accounts/acc1/messages/m1/revoke', body: { chatId: '15551230001' } },
		]);
	});

	it('Pin sends the duration; Unpin sends pinned:false and no duration', async () => {
		expect(await run({ resource: 'message', operation: 'pin', chatId: '15551230001', messageId: 'm1', pinned: true, pinDuration: '30d' })).toEqual([
			{ method: 'POST', path: '/v1/accounts/acc1/messages/m1/pin', body: { chatId: '15551230001', pinned: true, duration: '30d' } },
		]);
		expect(await run({ resource: 'message', operation: 'pin', chatId: '15551230001', messageId: 'm1', pinned: false })).toEqual([
			{ method: 'POST', path: '/v1/accounts/acc1/messages/m1/pin', body: { chatId: '15551230001', pinned: false } },
		]);
	});
});

describe('Send kinds → wire shapes', () => {
	it('Send Event converts times to epoch ms and nests the place', async () => {
		const [call] = await run({
			resource: 'message',
			operation: 'sendEvent',
			chatId: '15551230001',
			eventName: 'Consultation',
			eventStartTime: '2026-07-10T14:30:00Z',
			eventOptions: { endTime: '2026-07-10T15:30:00Z', locationName: 'Clinic', latitude: 30.05, longitude: 31.24, call: 'video' },
		});
		expect(call).toEqual({
			method: 'POST',
			path: '/v1/accounts/acc1/messages',
			body: {
				chatId: '15551230001',
				event: {
					name: 'Consultation',
					startTime: Date.parse('2026-07-10T14:30:00Z'),
					endTime: Date.parse('2026-07-10T15:30:00Z'),
					location: { name: 'Clinic', latitude: 30.05, longitude: 31.24 },
					call: 'video',
				},
			},
		});
	});

	it('Send Event refuses an unreadable start time instead of sending', async () => {
		await expect(run({ resource: 'message', operation: 'sendEvent', chatId: '15551230001', eventName: 'X', eventStartTime: 'tomorrow 9am' })).rejects.toThrow(/Start Time/);
	});

	it('Send Product posts {product: {productId}}', async () => {
		expect(await run({ resource: 'message', operation: 'sendProduct', chatId: '15551230001', productId: '24680' })).toEqual([
			{ method: 'POST', path: '/v1/accounts/acc1/messages', body: { chatId: '15551230001', product: { productId: '24680' } } },
		]);
	});

	it('Send Text sends linkPreview only when turned off', async () => {
		const on = await run({ resource: 'message', operation: 'sendText', chatId: '15551230001', text: 'https://x.example' });
		expect(on[0].body).toEqual({ chatId: '15551230001', text: 'https://x.example' });
		const off = await run({ resource: 'message', operation: 'sendText', chatId: '15551230001', text: 'https://x.example', textOptions: { linkPreview: false } });
		expect(off[0].body).toEqual({ chatId: '15551230001', text: 'https://x.example', linkPreview: false });
	});
});

describe('Contact → Get WhatsApp Profile', () => {
	it('is a GET under the contact, URL-encoded', async () => {
		expect(await run({ resource: 'contact', operation: 'getWhatsAppProfile', contactId: '123@lid' })).toEqual([
			{ method: 'GET', path: '/v1/accounts/acc1/contacts/123%40lid/whatsapp-profile' },
		]);
	});
});
