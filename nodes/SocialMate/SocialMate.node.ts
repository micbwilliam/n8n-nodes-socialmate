import type {
	IExecuteFunctions,
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	socialmateApiRequest,
	socialmateApiRequestAllItems,
	normalizeChatId,
	SOCIALMATE_CREDENTIAL,
	SocialMateBlockedError,
	isNotSocialMateError,
	asNodeError,
} from './GenericFunctions';
import { getAccounts, getAgents, getChats, getGroups } from './methods/loadOptions';
import { socialMateApiTest } from './methods/credentialTest';
import { accountIdProperty } from './descriptions/common';
import { agentOperations, agentFields } from './descriptions/agent';
import { messageOperations, messageFields } from './descriptions/message';
import { chatOperations, chatFields } from './descriptions/chat';
import { contactOperations, contactFields } from './descriptions/contact';
import { groupOperations, groupFields } from './descriptions/group';
import { mediaOperations, mediaFields } from './descriptions/media';
import { queueOperations, queueFields } from './descriptions/queue';
import { accountOperations, accountFields } from './descriptions/account';
import { syncOperations, syncFields } from './descriptions/sync';
import { webhookOperations, webhookFields } from './descriptions/webhook';
import { apiKeyOperations, apiKeyFields } from './descriptions/apiKey';
import { systemOperations, systemFields } from './descriptions/system';
import { statusOperations, statusFields } from './descriptions/status';

/** "Tue, 12:00" → unix ms (or null when empty). */
function toUnixMs(value: unknown): number | null {
	if (!value) return null;
	const ms = new Date(value as string).getTime();
	return Number.isNaN(ms) ? null : ms;
}

/**
 * Phone (any human format) → `<digits>@s.whatsapp.net`; JIDs pass through
 * unchanged. Reuses `normalizeChatId` so participants honor the same lenient
 * format rule (punctuation, `+`, `00` prefix) as the send recipient field.
 */
function toParticipantJid(token: string): string {
	const t = (token ?? '').trim();
	if (!t) return '';
	const normalized = normalizeChatId(t);
	return normalized.includes('@') ? normalized : `${normalized}@s.whatsapp.net`;
}

function splitCsv(value: string): string[] {
	return (value ?? '')
		.split(',')
		.map((s) => s.trim())
		.filter((s) => s.length > 0);
}

export class SocialMate implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'SocialMate',
		name: 'socialMate',
		icon: 'file:socialmate.svg',
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Control WhatsApp from n8n or an AI agent: send & read messages, look up contacts, manage groups, download media, queue paced batches of personalised messages, and fetch conversation memory (Get AI Context) — all through your self-hosted SocialMate server.',
		// Expose every operation to n8n AI Agents as callable tools. The agent
		// reads each operation/parameter description to decide what to call, so
		// keep those descriptions action-oriented. NOTE: the n8n instance must
		// also set N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true for community-node
		// tool usage (see README → "Use SocialMate as an AI Agent tool").
		usableAsTool: true,
		defaults: { name: 'SocialMate' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'socialMateApi', required: true, testedBy: 'socialMateApiTest' }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Account', value: 'account' },
					{ name: 'Agent', value: 'agent' },
					{ name: 'API Key', value: 'apiKey' },
					{ name: 'Chat', value: 'chat' },
					{ name: 'Contact', value: 'contact' },
					{ name: 'Group', value: 'group' },
					{ name: 'Media', value: 'media' },
					{ name: 'Message', value: 'message' },
					{ name: 'Queue', value: 'queue' },
					{ name: 'Status', value: 'status' },
					{ name: 'Sync', value: 'sync' },
					{ name: 'System', value: 'system' },
					{ name: 'Webhook', value: 'webhook' },
				],
				default: 'message',
			},
			...messageOperations,
			...chatOperations,
			...contactOperations,
			...groupOperations,
			...mediaOperations,
			...queueOperations,
			...accountOperations,
			...syncOperations,
			...webhookOperations,
			...apiKeyOperations,
			...systemOperations,
			...agentOperations,
			...statusOperations,
			accountIdProperty,
			...messageFields,
			...chatFields,
			...contactFields,
			...groupFields,
			...mediaFields,
			...queueFields,
			...accountFields,
			...syncFields,
			...webhookFields,
			...apiKeyFields,
			...systemFields,
			...agentFields,
			...statusFields,
		],
	};

	methods = {
		loadOptions: { getAccounts, getAgents, getChats, getGroups },
		credentialTest: { socialMateApiTest },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		// Account scope (v2.1): the API key defines which accounts it may use.
		// GET /v1/accounts is filtered server-side to exactly that set, so when an
		// operation's Account field is left empty we resolve it from the scope:
		// a single-account key auto-selects; a multi-account key requires a pick.
		// (Back-compat: an old credential's `accountId` still acts as the default.)
		const creds = await this.getCredentials(SOCIALMATE_CREDENTIAL);
		const legacyDefault = (creds.accountId as string) || '';
		let scopeDefault = legacyDefault;
		let scopeCount = legacyDefault ? 1 : -1;
		// Set when GET /v1/accounts proved the Server URL is not SocialMate. Thrown
		// from acc() — i.e. only by items that need an account, and inside the
		// per-item try, so continueOnFail() turns it into an error item instead of
		// aborting the whole run (and account-free operations still run).
		let scopeError: Error | null = null;
		if (!legacyDefault) {
			try {
				const accs = (await socialmateApiRequest.call(this, 'GET', '/v1/accounts')) as unknown;
				// The request layer already refuses a 2xx HTML page (the /admin console,
				// n8n itself). Anything else that is not an array — a JSON object, a
				// string that happens to parse — is still not an account list.
				if (!Array.isArray(accs)) {
					throw new NodeOperationError(
						this.getNode(),
						'The Server URL did not return SocialMate JSON — point it at the API root (e.g. http://127.0.0.1:3456), not the /admin console or n8n.',
					);
				}
				scopeCount = accs.length;
				if (accs.length === 1) scopeDefault = (accs[0] as { id: string }).id;
			} catch (error) {
				// Not SocialMate at all (an HTML page, a Cloudflare error): remember it,
				// so an item that needs an account fails with this clear message rather
				// than "No account is available for this API key".
				if (error instanceof NodeOperationError || isNotSocialMateError(error)) scopeError = error as Error;
				// Otherwise leave unresolved — a per-operation error is clearer than failing the whole run here.
			}
		}

		for (let i = 0; i < items.length; i++) {
			try {
				// Scheduled At: empty = as soon as possible (null); a value that does not
				// parse must fail the item, never degrade to null — that would send NOW.
				const scheduledAtMs = (value: unknown): number | null => {
					const ms = toUnixMs(value);
					if (ms === null && value) {
						throw new NodeOperationError(this.getNode(), 'Scheduled At is not a valid date-time', { itemIndex: i });
					}
					return ms;
				};
				const acc = (): string => {
					const explicit = (this.getNodeParameter('accountId', i, '') as string) || '';
					if (explicit) return explicit;
					if (scopeDefault) return scopeDefault;
					if (scopeError) throw scopeError;
					throw new NodeOperationError(
						this.getNode(),
						scopeCount > 1
							? `Select an Account — this API key can use ${scopeCount} accounts, so one can't be chosen automatically.`
							: 'No account is available for this API key. Check the connection in SocialMate → API & Integrations → n8n.',
						{ itemIndex: i },
					);
				};
				let responseData: unknown;
				let binary: INodeExecutionData['binary'];

				// ─── System ───────────────────────────────────────────────
				if (resource === 'system') {
					const systemPaths: Record<string, string> = {
						getCapabilities: '/v1/capabilities',
						getStatus: '/v1/status',
						getVersion: '/v1/version',
						getNetworkStatus: '/v1/network/status',
					};
					responseData = await socialmateApiRequest.call(this, 'GET', systemPaths[operation] ?? '/v1/version');
				}

				// ─── Account ──────────────────────────────────────────────
				else if (resource === 'account') {
					if (operation === 'getMany') responseData = await socialmateApiRequest.call(this, 'GET', '/v1/accounts');
					else if (operation === 'get') responseData = await socialmateApiRequest.call(this, 'GET', `/v1/accounts/${acc()}`);
					else if (operation === 'getProxy') responseData = await socialmateApiRequest.call(this, 'GET', `/v1/accounts/${acc()}/proxy`);
					else if (operation === 'setProxy') {
						responseData = await socialmateApiRequest.call(this, 'PUT', `/v1/accounts/${acc()}/proxy`, {
							url: this.getNodeParameter('proxyUrl', i) as string,
							enabled: this.getNodeParameter('proxyEnabled', i, true) as boolean,
						});
					} else if (operation === 'clearProxy') {
						responseData = await socialmateApiRequest.call(this, 'DELETE', `/v1/accounts/${acc()}/proxy`);
					} else responseData = await socialmateApiRequest.call(this, 'GET', `/v1/accounts/${acc()}/antiban`);
				}

				// ─── Chat ─────────────────────────────────────────────────
				else if (resource === 'chat') {
					responseData = await socialmateApiRequest.call(this, 'GET', `/v1/accounts/${acc()}/chats`);
				}

				// ─── Status (stories), read-only ─────────────────────────
				// The {data} envelope is unwrapped by the request layer, so each status
				// becomes one item. The tier window is enforced by the app.
				else if (resource === 'status') {
					const opts = this.getNodeParameter('statusOptions', i, {}) as IDataObject;
					// The app caps a page at 500.
					const qs: IDataObject = { limit: Math.min(500, this.getNodeParameter('limit', i, 50) as number) };
					if (typeof opts.since === 'number' && opts.since > 0) qs.since = opts.since;
					responseData = await socialmateApiRequest.call(this, 'GET', `/v1/accounts/${acc()}/statuses`, {}, qs);
				}

				// ─── Contact ──────────────────────────────────────────────
				else if (resource === 'contact') {
					if (operation === 'get') {
						const contactId = this.getNodeParameter('contactId', i) as string;
						responseData = await socialmateApiRequest.call(this, 'GET', `/v1/accounts/${acc()}/contacts/${contactId}`);
					} else if (operation === 'getWhatsAppProfile') {
						// Asked live from WhatsApp — a non-business contact never answers the
						// business query, so this can take ~10 s.
						const contactId = this.getNodeParameter('contactId', i) as string;
						responseData = await socialmateApiRequest.call(
							this,
							'GET',
							`/v1/accounts/${acc()}/contacts/${encodeURIComponent(contactId)}/whatsapp-profile`,
						);
					} else if (operation === 'update') {
						// Agent Memory: save what the agent learned. Only fields the user
						// added are sent, so an omitted field is left unchanged on the app.
						const contactId = this.getNodeParameter('contactId', i) as string;
						const enrichment = this.getNodeParameter('enrichment', i, {}) as IDataObject;
						const body: IDataObject = {};
						for (const key of ['customName', 'notes', 'email', 'company'] as const) {
							if (enrichment[key] !== undefined) body[key] = enrichment[key];
						}
						if (typeof enrichment.tags === 'string' && enrichment.tags.trim()) {
							body.tags = enrichment.tags.split(',').map((t) => t.trim()).filter(Boolean);
						}
						responseData = await socialmateApiRequest.call(this, 'PATCH', `/v1/accounts/${acc()}/contacts/${encodeURIComponent(contactId)}`, body);
					} else {
						const search = this.getNodeParameter('search', i, '') as string;
						const qs: IDataObject = search ? { search } : {};
						const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
						const limit = returnAll ? 0 : (this.getNodeParameter('limit', i, 50) as number);
						responseData = await socialmateApiRequestAllItems.call(this, `/v1/accounts/${acc()}/contacts`, qs, returnAll, limit);
					}
				}

				// ─── Message ──────────────────────────────────────────────
				else if (resource === 'message') {
					// Every operation that produces a chat bubble shares one path: build
					// the content block, then POST /messages with the shared send options.
					const CONTENT_OPS = ['sendText', 'sendMedia', 'sendPoll', 'sendLocation', 'sendContact', 'sendEvent', 'sendProduct'];
					if (CONTENT_OPS.includes(operation)) {
						const chatId = normalizeChatId(this.getNodeParameter('chatId', i) as string);
						const sendOptions = this.getNodeParameter('sendOptions', i, {}) as IDataObject;
						const body: IDataObject = { chatId, ...sendOptions };

						if (operation === 'sendText') {
							body.text = this.getNodeParameter('text', i) as string;
							const textOptions = this.getNodeParameter('textOptions', i, {}) as IDataObject;
							// Previews are on by default server-side; only an explicit opt-out is sent.
							if (textOptions.linkPreview === false) body.linkPreview = false;
						} else if (operation === 'sendMedia') {
							const mediaType = this.getNodeParameter('mediaType', i) as string;
							const mediaSource = this.getNodeParameter('mediaSource', i) as string;
							const extra = this.getNodeParameter('mediaOptions', i, {}) as IDataObject;
							const media: IDataObject = { type: mediaType, ...extra };
							if (mediaSource === 'url') {
								media.url = this.getNodeParameter('mediaUrl', i) as string;
							} else if (mediaSource === 'base64') {
								media.base64 = this.getNodeParameter('mediaBase64', i) as string;
							} else {
								const prop = this.getNodeParameter('binaryPropertyName', i) as string;
								const buffer = await this.helpers.getBinaryDataBuffer(i, prop);
								media.base64 = buffer.toString('base64');
								const meta = items[i].binary?.[prop];
								if (meta?.fileName && !media.filename) media.filename = meta.fileName;
								if (meta?.mimeType && !media.mimetype) media.mimetype = meta.mimeType;
							}
							body.media = media;
						} else if (operation === 'sendPoll') {
							const options = (this.getNodeParameter('pollOptions', i) as string)
								.split(',')
								.map((o) => o.trim())
								.filter((o) => o.length > 0);
							body.poll = {
								name: this.getNodeParameter('pollName', i) as string,
								options,
								selectableCount: this.getNodeParameter('pollSelectableCount', i, 1) as number,
							};
						} else if (operation === 'sendEvent') {
							const o = this.getNodeParameter('eventOptions', i, {}) as IDataObject;
							const startTime = toUnixMs(this.getNodeParameter('eventStartTime', i));
							if (startTime === null) {
								throw new NodeOperationError(this.getNode(), 'Start Time is not a valid date-time', { itemIndex: i });
							}
							const endTime = toUnixMs(o.endTime);
							if (o.endTime && endTime === null) {
								throw new NodeOperationError(this.getNode(), 'End Time is not a valid date-time', { itemIndex: i });
							}
							const location: IDataObject = {};
							if (o.locationName) location.name = o.locationName;
							if (o.address) location.address = o.address;
							if (o.latitude !== undefined && o.longitude !== undefined) {
								location.latitude = o.latitude;
								location.longitude = o.longitude;
							}
							body.event = {
								name: this.getNodeParameter('eventName', i) as string,
								startTime,
								...(endTime !== null ? { endTime } : {}),
								...(o.description ? { description: o.description } : {}),
								...(Object.keys(location).length ? { location } : {}),
								...(o.call ? { call: o.call } : {}),
							};
						} else if (operation === 'sendProduct') {
							body.product = { productId: this.getNodeParameter('productId', i) as string };
						} else if (operation === 'sendLocation') {
							const extra = this.getNodeParameter('locationOptions', i, {}) as IDataObject;
							body.location = {
								latitude: this.getNodeParameter('latitude', i) as number,
								longitude: this.getNodeParameter('longitude', i) as number,
								...extra,
							};
						} else {
							const collection = this.getNodeParameter('contacts', i, {}) as {
								contact?: Array<{ fullName: string; phone: string; organization?: string }>;
							};
							body.contacts = (collection.contact ?? []).map((c) => ({
								fullName: c.fullName,
								phone: c.phone,
								...(c.organization ? { organization: c.organization } : {}),
							}));
						}

						try {
							responseData = await socialmateApiRequest.call(this, 'POST', `/v1/accounts/${acc()}/messages`, body);
						} catch (err) {
							// Anti-ban refused the send (typically Free tier with no
							// auto-queue). Surface it as a structured outcome parallel to
							// 200 `{ sent }` / 202 `{ queued }` so a workflow can branch
							// (e.g. IF blocked → Queue: Enqueue on Pro) instead of hanging
							// or failing on an opaque error.
							if (err instanceof SocialMateBlockedError) {
								responseData = {
									sent: false,
									blocked: true,
									reason: err.reason,
									retryAfterMs: err.retryAfterMs,
									...(err.hint ? { hint: err.hint } : {}),
									...(err.upgrade ? { upgrade: err.upgrade } : {}),
									message: err.message,
								};
							} else {
								throw asNodeError(this.getNode(), err, i);
							}
						}
					}
					// Signal lane — no chat bubble, no send budget, no risk impact.
					// A 429 here is the independent signal limiter
					// (`reason:'signal_rate_limit'`), not the message rate limiter: the
					// request layer waits out a short one and retries; an hourly/daily
					// cap fails the item with the server's "try again in Ns" message.
					else if (operation === 'react') {
						const chatId = normalizeChatId(this.getNodeParameter('chatId', i) as string);
						const messageId = this.getNodeParameter('messageId', i) as string;
						responseData = await socialmateApiRequest.call(
							this,
							'POST',
							`/v1/accounts/${acc()}/messages/${encodeURIComponent(messageId)}/reaction`,
							{ chatId, emoji: this.getNodeParameter('emoji', i, '') as string },
						);
					} else if (operation === 'edit' || operation === 'revoke' || operation === 'pin') {
						const chatId = normalizeChatId(this.getNodeParameter('chatId', i) as string);
						const messageId = encodeURIComponent(this.getNodeParameter('messageId', i) as string);
						const path = `/v1/accounts/${acc()}/messages/${messageId}`;
						if (operation === 'edit') {
							responseData = await socialmateApiRequest.call(this, 'POST', `${path}/edit`, {
								chatId,
								text: this.getNodeParameter('text', i) as string,
							});
						} else if (operation === 'revoke') {
							responseData = await socialmateApiRequest.call(this, 'POST', `${path}/revoke`, { chatId });
						} else {
							const pinned = this.getNodeParameter('pinned', i, true) as boolean;
							responseData = await socialmateApiRequest.call(this, 'POST', `${path}/pin`, {
								chatId,
								pinned,
								...(pinned ? { duration: this.getNodeParameter('pinDuration', i, '7d') as string } : {}),
							});
						}
					} else if (operation === 'markRead') {
						const chatId = normalizeChatId(this.getNodeParameter('chatId', i) as string);
						const raw = (this.getNodeParameter('messageIds', i, '') as string).trim();
						const messageIds = raw
							? raw.split(',').map((m) => m.trim()).filter((m) => m.length > 0)
							: undefined;
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/accounts/${acc()}/messages/read`, {
							chatId,
							...(messageIds ? { messageIds } : {}),
						});
					} else if (operation === 'sendTyping') {
						const chatId = normalizeChatId(this.getNodeParameter('chatId', i) as string);
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/accounts/${acc()}/presence`, {
							chatId,
							state: this.getNodeParameter('presenceState', i) as string,
						});
					} else if (operation === 'getAiContext') {
						const chatId = normalizeChatId(this.getNodeParameter('chatId', i) as string);
						const o = this.getNodeParameter('aiContextOptions', i, {}) as IDataObject;
						const qs: IDataObject = { chatId };
						if (o.maxMessages !== undefined) qs.maxMessages = o.maxMessages;
						if (o.maxTokens !== undefined) qs.maxTokens = o.maxTokens;
						if (o.format) qs.format = o.format;
						if (o.includeTimestamps !== undefined) qs.includeTimestamps = o.includeTimestamps ? '1' : '0';
						if (o.beforeTs) qs.beforeTs = o.beforeTs;
						if (o.order) qs.order = o.order;
						responseData = await socialmateApiRequest.call(this, 'GET', `/v1/accounts/${acc()}/ai-context`, {}, qs);
					} else if (operation === 'getPollResults') {
						const messageId = this.getNodeParameter('messageId', i) as string;
						responseData = await socialmateApiRequest.call(
							this,
							'GET',
							`/v1/accounts/${acc()}/polls/${encodeURIComponent(messageId)}`,
						);
					} else {
						const filters = this.getNodeParameter('searchFilters', i, {}) as IDataObject;
						const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
						const limit = returnAll ? 0 : (this.getNodeParameter('limit', i, 50) as number);
						responseData = await socialmateApiRequestAllItems.call(this, `/v1/accounts/${acc()}/messages`, filters, returnAll, limit);
					}
				}

				// ─── Group ────────────────────────────────────────────────
				else if (resource === 'group') {
					const base = `/v1/accounts/${acc()}/groups`;
					if (operation === 'getMany') responseData = await socialmateApiRequest.call(this, 'GET', base);
					else if (operation === 'get') responseData = await socialmateApiRequest.call(this, 'GET', `${base}/${this.getNodeParameter('groupId', i)}`);
					else if (operation === 'create') {
						const participants = splitCsv(this.getNodeParameter('participants', i) as string).map(toParticipantJid);
						responseData = await socialmateApiRequest.call(this, 'POST', base, { name: this.getNodeParameter('groupName', i), participants });
					} else if (operation === 'updateParticipants') {
						const participants = splitCsv(this.getNodeParameter('participants', i) as string).map(toParticipantJid);
						responseData = await socialmateApiRequest.call(this, 'POST', `${base}/${this.getNodeParameter('groupId', i)}/participants`, {
							participants,
							action: this.getNodeParameter('participantAction', i),
						});
					} else if (operation === 'setSubject') {
						responseData = await socialmateApiRequest.call(this, 'PUT', `${base}/${this.getNodeParameter('groupId', i)}/subject`, { subject: this.getNodeParameter('subject', i) });
					} else if (operation === 'setDescription') {
						responseData = await socialmateApiRequest.call(this, 'PUT', `${base}/${this.getNodeParameter('groupId', i)}/description`, { description: this.getNodeParameter('description', i) });
					} else if (operation === 'getInvite') {
						responseData = await socialmateApiRequest.call(this, 'GET', `${base}/${this.getNodeParameter('groupId', i)}/invite`);
					} else {
						responseData = await socialmateApiRequest.call(this, 'POST', `${base}/${this.getNodeParameter('groupId', i)}/leave`);
					}
				}

				// ─── Media ────────────────────────────────────────────────
				else if (resource === 'media') {
					const base = `/v1/accounts/${acc()}/media`;
					if (operation === 'getMany') {
						const filters = this.getNodeParameter('mediaFilters', i, {}) as IDataObject;
						const qs: IDataObject = {};
						for (const [k, v] of Object.entries(filters)) if (v !== '' && v !== 'all') qs[k] = v;
						const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
						const limit = returnAll ? 0 : (this.getNodeParameter('limit', i, 50) as number);
						responseData = await socialmateApiRequestAllItems.call(this, base, qs, returnAll, limit);
					} else if (operation === 'getStats') {
						responseData = await socialmateApiRequest.call(this, 'GET', `${base}/stats`);
					} else if (operation === 'getDownloadQueue') {
						// Server-wide download queue — not account-scoped.
						responseData = await socialmateApiRequest.call(this, 'GET', '/v1/media/queue');
					} else if (operation === 'cleanup') {
						// Server-wide retention/quota sweep (Pro). 402 if Free.
						responseData = await socialmateApiRequest.call(this, 'POST', '/v1/media/cleanup');
					} else {
						const mediaId = this.getNodeParameter('mediaId', i) as string;
						if (operation === 'get') responseData = await socialmateApiRequest.call(this, 'GET', `${base}/${mediaId}`);
						else if (operation === 'forceDownload') responseData = await socialmateApiRequest.call(this, 'POST', `${base}/${mediaId}/download`);
						else if (operation === 'setContext') {
							// Agent Memory: cache the description the agent's own model produced.
							const opts = this.getNodeParameter('contextOptions', i, {}) as IDataObject;
							const body: IDataObject = { context: this.getNodeParameter('context', i) as string };
							if (opts.source) body.source = opts.source;
							if (opts.overwrite !== undefined) body.overwrite = opts.overwrite;
							responseData = await socialmateApiRequest.call(this, 'PUT', `${base}/${encodeURIComponent(mediaId)}/context`, body);
						}
						else if (operation === 'delete') responseData = await socialmateApiRequest.call(this, 'DELETE', `${base}/${mediaId}`);
						else if (operation === 'getThumbnail') {
							// Stream the inline JPEG thumbnail into a binary field.
							const buffer = (await socialmateApiRequest.call(this, 'GET', `${base}/${mediaId}/thumbnail`, {}, {}, { encoding: 'arraybuffer' })) as Buffer;
							const prop = this.getNodeParameter('binaryPropertyName', i) as string;
							binary = { [prop]: await this.helpers.prepareBinaryData(buffer, `${mediaId}.jpg`, 'image/jpeg') };
							responseData = { id: mediaId, thumbnail: true };
						} else {
							// getFile — fetch metadata for name/mime, then stream the bytes into a binary field.
							const meta = (await socialmateApiRequest.call(this, 'GET', `${base}/${mediaId}`)) as IDataObject;
							const buffer = (await socialmateApiRequest.call(this, 'GET', `${base}/${mediaId}/file`, {}, {}, { encoding: 'arraybuffer' })) as Buffer;
							const prop = this.getNodeParameter('binaryPropertyName', i) as string;
							const fileName = (meta.fileName as string) || `${mediaId}`;
							const mimeType = (meta.mimeType as string) || 'application/octet-stream';
							binary = { [prop]: await this.helpers.prepareBinaryData(buffer, fileName, mimeType) };
							responseData = meta;
						}
					}
				}

				// ─── Queue ────────────────────────────────────────────────
				else if (resource === 'queue') {
					if (operation === 'enqueue') {
						const opts = this.getNodeParameter('enqueueOptions', i, {}) as IDataObject;
						const body: IDataObject = {
							chatId: normalizeChatId(this.getNodeParameter('chatId', i) as string),
							content: this.getNodeParameter('content', i) as string,
						};
						if (opts.displayName) body.displayName = opts.displayName;
						if (opts.priority !== undefined) body.priority = opts.priority;
						if (opts.maxRetries !== undefined) body.maxRetries = opts.maxRetries;
						body.scheduledAt = scheduledAtMs(opts.scheduledAt);
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/accounts/${acc()}/queue/items`, body);
					} else if (operation === 'import') {
						const opts = this.getNodeParameter('importOptions', i, {}) as IDataObject;
						const rawRows = this.getNodeParameter('rows', i) as unknown;
						const rows = typeof rawRows === 'string' ? JSON.parse(rawRows) : rawRows;
						const body: IDataObject = {
							template: this.getNodeParameter('template', i) as string,
							rows,
							scheduledAt: scheduledAtMs(opts.scheduledAt),
						};
						if (opts.batchName) body.batchName = opts.batchName;
						if (opts.priority !== undefined) body.priority = opts.priority;
						if (opts.maxRetries !== undefined) body.maxRetries = opts.maxRetries;
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/accounts/${acc()}/queue/import`, body);
					} else if (operation === 'getStatus') {
						responseData = await socialmateApiRequest.call(this, 'GET', '/v1/queue/status');
					} else if (operation === 'getItems') {
						// /v1/queue/items IS offset/limit paginated → page through it.
						const qs: IDataObject = { ...(this.getNodeParameter('itemFilters', i, {}) as IDataObject) };
						const accountId = (this.getNodeParameter('accountId', i, '') as string) || scopeDefault;
						if (accountId) qs.accountId = accountId;
						const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
						const limit = returnAll ? 0 : (this.getNodeParameter('limit', i, 50) as number);
						responseData = await socialmateApiRequestAllItems.call(this, '/v1/queue/items', qs, returnAll, limit);
					} else if (operation === 'getBatches') {
						// /v1/queue/batches returns a bare, non-paginated array (no
						// offset/total), so it must NOT go through the offset pager —
						// that would loop forever once there are >= a page of batches.
						// One GET, then apply the client-side limit.
						const qs: IDataObject = {};
						const accountId = (this.getNodeParameter('accountId', i, '') as string) || scopeDefault;
						if (accountId) qs.accountId = accountId;
						const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
						const limit = returnAll ? 0 : (this.getNodeParameter('limit', i, 50) as number);
						const batches = (await socialmateApiRequest.call(this, 'GET', '/v1/queue/batches', {}, qs)) as IDataObject[];
						const list = Array.isArray(batches) ? batches : [];
						responseData = !returnAll && limit > 0 ? list.slice(0, limit) : list;
					} else if (operation === 'cancelItem') {
						responseData = await socialmateApiRequest.call(this, 'DELETE', `/v1/queue/items/${this.getNodeParameter('itemId', i)}`);
					} else if (operation === 'retryItem') {
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/queue/items/${this.getNodeParameter('itemId', i)}/retry`);
					} else if (operation === 'cancelBatch') {
						responseData = await socialmateApiRequest.call(this, 'DELETE', `/v1/queue/batches/${this.getNodeParameter('batchId', i)}`);
					} else if (operation === 'retryBatch') {
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/queue/batches/${this.getNodeParameter('batchId', i)}/retry`);
					} else {
						// pause / resume
						const scope = this.getNodeParameter('pauseScope', i, 'account') as string;
						const body: IDataObject = {};
						if (scope === 'account') body.accountId = acc();
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/queue/${operation}`, body);
					}
				}

				// ─── Sync ─────────────────────────────────────────────────
				else if (resource === 'sync') {
					if (operation === 'trigger') {
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/accounts/${acc()}/sync`, { type: this.getNodeParameter('syncType', i, 'full') });
					} else {
						responseData = await socialmateApiRequest.call(this, 'GET', '/v1/sync/status');
					}
				}

				// ─── Webhook ──────────────────────────────────────────────
				else if (resource === 'webhook') {
					if (operation === 'getMany') responseData = await socialmateApiRequest.call(this, 'GET', '/v1/webhooks');
					else if (operation === 'get') responseData = await socialmateApiRequest.call(this, 'GET', `/v1/webhooks/${this.getNodeParameter('webhookId', i)}`);
					else if (operation === 'create') {
						responseData = await socialmateApiRequest.call(this, 'POST', '/v1/webhooks', {
							label: this.getNodeParameter('label', i),
							url: this.getNodeParameter('url', i),
							events: splitCsv(this.getNodeParameter('events', i, '') as string),
							enabled: true,
						});
					} else if (operation === 'update') {
						const fields = this.getNodeParameter('updateFields', i, {}) as IDataObject;
						const body: IDataObject = { ...fields };
						if (typeof fields.events === 'string') body.events = splitCsv(fields.events);
						responseData = await socialmateApiRequest.call(this, 'PATCH', `/v1/webhooks/${this.getNodeParameter('webhookId', i)}`, body);
					} else if (operation === 'delete') {
						responseData = await socialmateApiRequest.call(this, 'DELETE', `/v1/webhooks/${this.getNodeParameter('webhookId', i)}`);
					} else if (operation === 'test') {
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/webhooks/${this.getNodeParameter('webhookId', i)}/test`);
					} else {
						responseData = await socialmateApiRequest.call(this, 'GET', `/v1/webhooks/${this.getNodeParameter('webhookId', i)}/deliveries`);
					}
				}

				// ─── API Key ──────────────────────────────────────────────
				else if (resource === 'apiKey') {
					if (operation === 'getMany') responseData = await socialmateApiRequest.call(this, 'GET', '/v1/api-keys');
					else if (operation === 'create') {
						responseData = await socialmateApiRequest.call(this, 'POST', '/v1/api-keys', {
							label: this.getNodeParameter('label', i),
							scopes: this.getNodeParameter('scopes', i, ['read', 'send']),
						});
					} else if (operation === 'rotate') {
						responseData = await socialmateApiRequest.call(this, 'POST', `/v1/api-keys/${this.getNodeParameter('keyId', i)}/rotate`);
					} else {
						responseData = await socialmateApiRequest.call(this, 'DELETE', `/v1/api-keys/${this.getNodeParameter('keyId', i)}`);
					}
				}

				// ─── Agent (native AI agent, Pro `aiEnabled`) ─────────────
				else if (resource === 'agent') {
					if (operation === 'getMany') {
						responseData = await socialmateApiRequest.call(this, 'GET', '/v1/agents');
					} else if (operation === 'getUsageSummary') {
						responseData = await socialmateApiRequest.call(this, 'GET', '/v1/usage/summary');
					} else {
						const agentId = (this.getNodeParameter('agentId', i) as string).trim();
						if (!agentId) throw new NodeOperationError(this.getNode(), 'Select an Agent.', { itemIndex: i });
						const base = `/v1/agents/${encodeURIComponent(agentId)}`;
						const chatPath = (): string => {
							const jid = toParticipantJid(this.getNodeParameter('agentChatId', i) as string);
							if (!jid) throw new NodeOperationError(this.getNode(), 'Chat ID / Phone Number is required.', { itemIndex: i });
							return `${base}/chats/${encodeURIComponent(jid)}`;
						};

						if (operation === 'get') {
							responseData = await socialmateApiRequest.call(this, 'GET', base);
						} else if (operation === 'update') {
							// Only fields the user added are sent; the app ignores `status`
							// here (Pause / Resume own it). `configVersion` is the optimistic
							// lock — a stale one answers 409 version_conflict.
							const fields = this.getNodeParameter('agentUpdateFields', i, {}) as IDataObject;
							const body: IDataObject = {};
							for (const key of ['name', 'goal', 'purpose', 'autonomy', 'customPrompt'] as const) {
								if (fields[key] !== undefined) body[key] = fields[key];
							}
							if (typeof fields.configVersion === 'number' && fields.configVersion > 0) body.configVersion = fields.configVersion;
							responseData = await socialmateApiRequest.call(this, 'PATCH', base, body);
						} else if (operation === 'pause' || operation === 'resume') {
							responseData = await socialmateApiRequest.call(this, 'POST', `${base}/${operation}`);
						} else if (operation === 'getUsage') {
							responseData = await socialmateApiRequest.call(this, 'GET', `${base}/usage`, {}, { range: this.getNodeParameter('usageRange', i, '7d') as string });
						} else if (operation === 'getApprovals') {
							responseData = await socialmateApiRequest.call(this, 'GET', `${base}/approvals`, {}, { status: this.getNodeParameter('approvalStatus', i, 'pending') as string });
						} else if (operation === 'decideApproval') {
							const opts = this.getNodeParameter('decisionOptions', i, {}) as IDataObject;
							const body: IDataObject = { decision: this.getNodeParameter('decision', i) as string };
							if (opts.note) body.note = opts.note;
							if (opts.decidedBy) body.decidedBy = opts.decidedBy;
							const approvalId = (this.getNodeParameter('approvalId', i) as string).trim();
							responseData = await socialmateApiRequest.call(this, 'POST', `${base}/approvals/${encodeURIComponent(approvalId)}`, body);
						} else if (operation === 'getHandoffs') {
							responseData = await socialmateApiRequest.call(this, 'GET', `${base}/handoffs`, {}, { status: this.getNodeParameter('handoffStatus', i, 'open') as string });
						} else if (operation === 'takeOverChat') {
							responseData = await socialmateApiRequest.call(this, 'POST', `${chatPath()}/takeover`);
						} else if (operation === 'releaseChat') {
							responseData = await socialmateApiRequest.call(this, 'POST', `${chatPath()}/release`);
						} else if (operation === 'replyInChat') {
							responseData = await socialmateApiRequest.call(this, 'POST', `${chatPath()}/reply`, { text: this.getNodeParameter('replyText', i) as string });
						} else if (operation === 'sendEvent') {
							const opts = this.getNodeParameter('eventOptions', i, {}) as IDataObject;
							const recipient: IDataObject = { phone: (this.getNodeParameter('recipientPhone', i) as string).trim() };
							if (opts.recipientName) recipient.name = opts.recipientName;
							if (opts.recipientLocale) recipient.locale = opts.recipientLocale;
							const body: IDataObject = {
								type: (this.getNodeParameter('eventType', i) as string).trim(),
								idempotencyKey: (this.getNodeParameter('idempotencyKey', i) as string).trim(),
								recipient,
							};
							if (opts.job) body.job = opts.job;
							if (typeof opts.instruction === 'string' && opts.instruction.trim()) body.instruction = opts.instruction.trim().slice(0, 1000);
							if (opts.audience === 'owner' || opts.audience === 'customer') body.audience = opts.audience;
							if (opts.data !== undefined && opts.data !== '') {
								let data: unknown = opts.data;
								if (typeof data === 'string') {
									try {
										data = JSON.parse(data);
									} catch {
										throw new NodeOperationError(this.getNode(), 'Data (JSON) is not valid JSON.', { itemIndex: i });
									}
								}
								if (!data || typeof data !== 'object' || Array.isArray(data)) {
									throw new NodeOperationError(this.getNode(), 'Data (JSON) must be a JSON object, e.g. { "orderNumber": "1042" }.', { itemIndex: i });
								}
								if (Object.keys(data as IDataObject).length > 0) body.data = data as IDataObject;
							}
							if (opts.consentSource) {
								const consent: IDataObject = { source: opts.consentSource };
								const at = toUnixMs(opts.consentAt);
								if (at !== null) consent.at = at;
								body.consent = consent;
							}
							const occurredMs = toUnixMs(opts.occurredAt);
							if (occurredMs !== null) body.occurredAt = new Date(occurredMs).toISOString();
							responseData = await socialmateApiRequest.call(this, 'POST', `${base}/events`, body);
						} else if (operation === 'getBusinessProfile') {
							responseData = await socialmateApiRequest.call(this, 'GET', `${base}/business`);
						} else if (operation === 'getBusinessProfileVersions') {
							responseData = await socialmateApiRequest.call(this, 'GET', `${base}/business/versions`);
						} else if (operation === 'getKnowledge') {
							responseData = await socialmateApiRequest.call(this, 'GET', `${base}/knowledge`);
						} else if (operation === 'addKnowledge') {
							const opts = this.getNodeParameter('knowledgeOptions', i, {}) as IDataObject;
							const body: IDataObject = { content: this.getNodeParameter('knowledgeContent', i) as string };
							if (opts.kind) body.kind = opts.kind;
							if (opts.title) body.title = opts.title;
							if (opts.shared !== undefined) body.shared = opts.shared;
							responseData = await socialmateApiRequest.call(this, 'POST', `${base}/knowledge`, body);
						} else {
							throw new NodeOperationError(this.getNode(), `Unknown Agent operation "${operation}".`, { itemIndex: i });
						}
					}
				}

				// ─── Collect ──────────────────────────────────────────────
				if (Array.isArray(responseData)) {
					for (const entry of responseData) {
						returnData.push({ json: entry as IDataObject, pairedItem: { item: i } });
					}
				} else {
					returnData.push({
						json: (responseData ?? {}) as IDataObject,
						...(binary ? { binary } : {}),
						pairedItem: { item: i },
					});
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				throw asNodeError(this.getNode(), error, i);
			}
		}

		return [returnData];
	}
}
