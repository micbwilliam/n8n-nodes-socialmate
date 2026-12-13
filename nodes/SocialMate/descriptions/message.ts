import type { INodeProperties } from 'n8n-workflow';

export const messageOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['message'] } },
		options: [
			{
				name: 'Delete for Everyone',
				value: 'revoke',
				action: 'Delete a message for everyone',
				description: 'Deletes a message YOUR account sent, for everyone in the chat — the recipient sees "This message was deleted". Use only to take back a real mistake (a wrong customer detail, the wrong file); it cannot be undone. Only your own messages, within 48 hours: otherwise SocialMate answers 422 with reason not_own or too_old (404 when the message is not found). The message must belong to the given chat (404 otherwise); an already deleted message answers 422 deleted. Returns {ok, messageId, chatId, revoked: true}. Signal lane — no message-send budget, no risk impact; a 429 means the signal rate limit was hit. Requires Pro.',
			},
			{
				name: 'Edit',
				value: 'edit',
				action: 'Edit a sent message',
				description: 'Replaces the text of a message YOUR account sent with the full new text — WhatsApp shows it as "Edited". Use to fix a typo or a wrong price or time right after sending, instead of sending a "*correction". Only your own text messages, within WhatsApp\'s 15-minute edit window: otherwise SocialMate answers 422 with reason not_own, not_text or too_old (404 when the message is not found). The message must belong to the given chat (404 otherwise); at most 3 edits per message (422 limit); a deleted message cannot be edited (422 deleted); quiet hours or duplicate-text protection can refuse it (429). Returns {ok, messageId, chatId, edited: true}. Signal lane — no message-send budget, no risk impact; a 429 means the signal rate limit was hit. Requires Pro.',
			},
			{
				name: 'Get AI Context',
				value: 'getAiContext',
				action: 'Get AI conversation context',
				description: 'Returns a chat\'s recent history as a role-mapped, token-windowed transcript (the contact = user, your account = assistant) ready to paste into an AI agent\'s prompt or memory. This is the recommended way to give an agent conversation memory before it replies. Returns {account, chat, transcript, messages, meta}, where each entry in messages is a conversation turn — {role, name, content, ts, type} plus, where they exist, reactions, a poll tally, and the cached description of any media. Those turns are conversation, not delivery records: they carry no status field, so to check whether a message was actually delivered or read, use Search / List, whose rows do carry status. Use this — not Search — to feed an LLM. Requires Pro.',
			},
			{
				name: 'Get Poll Results',
				value: 'getPollResults',
				action: 'Get poll results',
				description: 'Reads back a poll\'s results by its message ID: every option, how many people picked each, and who voted for what. Use after Send Poll to find out whether it was answered — poll results are not pushed to you (the Trigger node\'s "Poll Vote" event fires per vote; this reads the current standing). Re-voting replaces a person\'s earlier choice, so the counts never double-count, and an option nobody picked is still listed at 0. Requires Pro.',
			},
			{
				name: 'Mark Read',
				value: 'markRead',
				action: 'Mark a chat read',
				description: 'Sends read receipts (blue ticks) for a chat, so the contact knows their message was seen. Leave Message IDs empty to acknowledge everything unread in the chat. Use after your workflow has handled an incoming message. Available on every tier — read receipts consume no message-send budget and do not raise the anti-ban risk score.',
			},
			{
				name: 'Pin / Unpin',
				value: 'pin',
				action: 'Pin or unpin a message',
				description: 'Pins a message (yours or theirs) to the top of the chat for 24 hours, 7 days or 30 days, or unpins it (turn Pinned off). Use for what the person will need to find later — an order summary, a booking confirmation, payment details. Returns {ok, messageId, chatId, pinned, duration} (duration is null after an unpin); 404 when the message is not found. Signal lane — no message-send budget, no risk impact (unpinning is never rate-limited). Unpinning is refused (429) while the account is paused or banned. Requires Pro.',
			},
			{
				name: 'React',
				value: 'react',
				action: 'React to a message',
				description: 'Adds an emoji reaction to a message, or removes yours by passing an empty emoji. WhatsApp allows one reaction per sender per message, so a new emoji replaces your previous one. Use this to acknowledge a message without sending a reply. Available on every tier — reactions consume no message-send budget and do not raise the anti-ban risk score.',
			},
			{
				name: 'Search / List',
				value: 'search',
				action: 'Search or list messages',
				description: 'Reads raw persisted message rows for a chat, optionally full-text searched. Returns {data, pagination}, where each row carries its ID plus chatId, senderId, senderName, body, type, timestamp, fromMe, replyTo, any reactions, and status — "pending", "sent", "delivered" or "read". That status field is the only way to find out whether a message you sent actually landed: re-read a message here to see it advance to "delivered" or "read". Use this to find, count or verify specific messages; to give an AI agent conversation memory before it replies, use Get AI Context instead — it returns a role-mapped transcript rather than raw rows. Requires Pro.',
			},
			{
				name: 'Send Contact',
				value: 'sendContact',
				action: 'Send a contact card',
				description: 'Sends one or more contact cards (vCards) to a chat, so the recipient can tap to save or message them. Use to hand a lead to a colleague or share a support number. Returns {sent: true, messageId, chatId, type, timestamp, status} — status is "sent" once WhatsApp accepts it, and advances to "delivered" / "read" asynchronously, which you read back later with Search / List. Unlike Send Text, a contact card cannot be auto-queued when the anti-ban limiter blocks it: the send is refused with a retry-after rather than held, so retry it later. Requires Pro.',
			},
			{
				name: 'Send Event',
				value: 'sendEvent',
				action: 'Send an event invite',
				description: 'Sends a WhatsApp event invite card — a title, a start time, an optional end time, details and place, and optionally a WhatsApp call link — which the recipient can open and add to their calendar. Use to confirm a booking, a consultation or a viewing. (This is a message the person sees; to start one of SocialMate\'s own agent jobs from a business event, use Agent: Send Event.) Returns {sent: true, messageId, chatId, type, timestamp, status}. Never invent a date or a place. Times are in milliseconds: values that look like seconds, a start in the past, a start more than a year ahead, or an end that is not after the start or is more than 7 days after it are refused (400). Unlike Send Text, an event invite cannot be auto-queued when the anti-ban limiter blocks it: the send is refused with a retry-after rather than held, so retry it later. Requires Pro.',
			},
			{
				name: 'Send Location',
				value: 'sendLocation',
				action: 'Send a location',
				description: 'Sends a location pin (latitude/longitude, with an optional place name and address) to a chat. Use for directions, meeting points or delivery addresses — the recipient can tap it to open maps. Returns {sent: true, messageId, chatId, type, timestamp, status} — status is "sent" once WhatsApp accepts it, and advances to "delivered" / "read" asynchronously, which you read back later with Search / List. Unlike Send Text, a location cannot be auto-queued when the anti-ban limiter blocks it: the send is refused with a retry-after rather than held, so retry it later. Requires Pro.',
			},
			{
				name: 'Send Media',
				value: 'sendMedia',
				action: 'Send a media message',
				description: 'Sends an image, video, audio, document or sticker to a chat, from a URL, an input binary field, or base64. Returns the message ID and status. Use to send a file, photo or voice note. Requires Pro.',
			},
			{
				name: 'Send Poll',
				value: 'sendPoll',
				action: 'Send a poll',
				description: 'Sends a multiple-choice poll (2–12 options) to a chat. Use it instead of an open question when you need a structured answer — WhatsApp renders tappable options. Returns {sent: true, messageId, chatId, type, timestamp, status} — status is "sent" once WhatsApp accepts it, and advances to "delivered" / "read" asynchronously; note it describes the POLL\'s delivery, not whether anyone voted. Votes arrive on the Trigger node\'s "Poll Vote" event as they are cast; to read the current standing at any time, pass the returned messageId to Get Poll Results. Unlike Send Text, a poll cannot be auto-queued when the anti-ban limiter blocks it: the send is refused with a retry-after rather than held, so retry it later. Requires Pro.',
			},
			{
				name: 'Send Product',
				value: 'sendProduct',
				action: 'Send a catalog product card',
				description: 'Sends a product card (image, title, price) from this WhatsApp Business number\'s OWN catalog, so the customer can tap it to view the product. The Product ID must be a visible product in the account\'s catalog (set up in the WhatsApp Business app or Commerce Manager): SocialMate answers 404 for an unknown or hidden ID and 422 when the product has no image. Never invent an ID — describe the product in text instead. Returns {sent: true, messageId, chatId, type, timestamp, status}. Like a poll, a product card cannot be auto-queued when the anti-ban limiter blocks it: the send is refused with a retry-after, so retry it later. Requires Pro and a WhatsApp Business number with a catalog.',
			},
			{
				name: 'Send Text',
				value: 'sendText',
				action: 'Send a text message',
				description: 'Sends a plain-text WhatsApp message to one chat (a phone number or a group JID). Returns the message ID and delivery status. This is the primary way an agent replies to or notifies someone. A link in the text gets a preview card (turn off with the Link Preview option). Set Reply To Message ID to quote a message. For files use Send Media. Never loop this over a list of recipients — that is the pattern that gets numbers banned; when several people who are already waiting on you need the same news, use Queue: Queue a Batch. Available on every tier.',
			},
			{
				name: 'Send Typing',
				value: 'sendTyping',
				action: 'Send a typing indicator',
				description: 'Shows or clears a "typing…" / "recording audio…" indicator in a chat. Send Composing before a slow reply so the contact sees you are responding, then send the message; WhatsApp expires the indicator after about 10 seconds. Available on every tier — presence consumes no message-send budget.',
			},
		],
		default: 'sendText',
	},
];

const chatIdProperty: INodeProperties = {
	displayName: 'Chat ID / Phone Number',
	name: 'chatId',
	type: 'string',
	default: '',
	required: true,
	placeholder: '+1 555 123 4567 or 123456789@g.us',
	description:
		'A phone number in international format including the country code — punctuation, a leading + and a 00 prefix are all accepted (e.g. +1 (555) 123-4567, 15551234567). The country code is required. For a group, pass its JID ending in @g.us.',
	displayOptions: {
		show: {
			resource: ['message'],
			operation: ['sendText', 'sendMedia', 'sendPoll', 'sendLocation', 'sendContact', 'sendEvent', 'sendProduct', 'getAiContext', 'react', 'markRead', 'sendTyping', 'edit', 'revoke', 'pin'],
		},
	},
};

export const messageFields: INodeProperties[] = [
	chatIdProperty,

	// ── Send Text ──
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 3 },
		default: '',
		required: true,
		description: 'Message body (1–4096 characters)',
		displayOptions: { show: { resource: ['message'], operation: ['sendText'] } },
	},

	// ── Send Media ──
	{
		displayName: 'Media Type',
		name: 'mediaType',
		type: 'options',
		default: 'image',
		options: [
			{ name: 'Audio', value: 'audio' },
			{ name: 'Document', value: 'document' },
			{ name: 'Image', value: 'image' },
			{ name: 'Sticker', value: 'sticker' },
			{ name: 'Video', value: 'video' },
		],
		displayOptions: { show: { resource: ['message'], operation: ['sendMedia'] } },
	},
	{
		displayName: 'Media Source',
		name: 'mediaSource',
		type: 'options',
		default: 'url',
		options: [
			{ name: 'URL', value: 'url', description: 'A public HTTPS URL the server will fetch' },
			{ name: 'Binary Property', value: 'binary', description: 'Binary data from a previous node' },
			{ name: 'Base64', value: 'base64', description: 'A base64-encoded string' },
		],
		displayOptions: { show: { resource: ['message'], operation: ['sendMedia'] } },
	},
	{
		displayName: 'URL',
		name: 'mediaUrl',
		type: 'string',
		default: '',
		placeholder: 'https://example.com/photo.jpg',
		description: 'Public https URL of the file to send. The server fetches it. Preferred over base64: a rate-limited URL send can auto-queue on Pro.',
		displayOptions: { show: { resource: ['message'], operation: ['sendMedia'], mediaSource: ['url'] } },
	},
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		default: 'data',
		hint: 'The name of the input binary field containing the file to send',
		displayOptions: { show: { resource: ['message'], operation: ['sendMedia'], mediaSource: ['binary'] } },
	},
	{
		displayName: 'Base64 Data',
		name: 'mediaBase64',
		type: 'string',
		default: '',
		description: 'The file encoded as a base64 string (max ~20 MB). Prefer a URL where possible — base64 sends cannot auto-queue if rate-limited.',
		displayOptions: { show: { resource: ['message'], operation: ['sendMedia'], mediaSource: ['base64'] } },
	},
	{
		displayName: 'Additional Fields',
		name: 'mediaOptions',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['message'], operation: ['sendMedia'] } },
		options: [
			{ displayName: 'Caption', name: 'caption', type: 'string', default: '', description: 'Caption shown with the media (≤4096 chars)' },
			{ displayName: 'File Name', name: 'filename', type: 'string', default: '', description: 'Override the file name' },
			{ displayName: 'MIME Type', name: 'mimetype', type: 'string', default: '', description: 'Override the detected MIME type' },
		],
	},

	// ── Shared send options ──
	{
		displayName: 'Options',
		name: 'sendOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: ['message'], operation: ['sendText', 'sendMedia', 'sendPoll', 'sendLocation', 'sendContact', 'sendEvent', 'sendProduct'] } },
		options: [
			{
				displayName: 'Priority',
				name: 'priority',
				type: 'options',
				default: 2,
				description: 'Used if the message is auto-queued by the anti-ban pipeline (Pro)',
				options: [
					{ name: 'Urgent', value: 0 },
					{ name: 'High', value: 1 },
					{ name: 'Normal', value: 2 },
					{ name: 'Low', value: 3 },
				],
			},
			{
				displayName: 'Max Retries',
				name: 'maxRetries',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 10 },
				default: 3,
				description: 'Retries if auto-queued (Pro)',
			},
			{
				displayName: 'Reply To Message ID',
				name: 'replyTo',
				type: 'string',
				default: '',
				description:
					'Quote an existing message so this send appears as a threaded reply to it. Pass a message ID from a Trigger event, Search or an earlier send.',
			},
		],
	},
	{
		displayName: 'Options',
		name: 'textOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: ['message'], operation: ['sendText'] } },
		options: [
			{
				displayName: 'Link Preview',
				name: 'linkPreview',
				type: 'boolean',
				default: true,
				description: 'Whether a link in the text gets a preview card (title and thumbnail). On by default; turn off to send the bare link.',
			},
		],
	},

	// ── Send Event ──
	{
		displayName: 'Event Name',
		name: 'eventName',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'Consultation with Dr. Sami',
		description: 'The event title (≤255 chars)',
		displayOptions: { show: { resource: ['message'], operation: ['sendEvent'] } },
	},
	{
		displayName: 'Start Time',
		name: 'eventStartTime',
		type: 'dateTime',
		default: '',
		required: true,
		description: 'When the event starts',
		displayOptions: { show: { resource: ['message'], operation: ['sendEvent'] } },
	},
	{
		displayName: 'Event Options',
		name: 'eventOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: ['message'], operation: ['sendEvent'] } },
		options: [
			{
				displayName: 'Call Link',
				name: 'call',
				type: 'options',
				default: 'video',
				description: 'Attach a WhatsApp call link to the invite (for an online meeting)',
				options: [
					{ name: 'Audio Call', value: 'audio' },
					{ name: 'Video Call', value: 'video' },
				],
			},
			{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '', description: 'Event details (≤2048 chars)' },
			{ displayName: 'End Time', name: 'endTime', type: 'dateTime', default: '', description: 'When the event ends — must be after the start time' },
			{ displayName: 'Latitude', name: 'latitude', type: 'number', typeOptions: { numberPrecision: 6, minValue: -90, maxValue: 90 }, default: 0, description: 'Place latitude (set together with Longitude). Never guess coordinates.' },
			{ displayName: 'Longitude', name: 'longitude', type: 'number', typeOptions: { numberPrecision: 6, minValue: -180, maxValue: 180 }, default: 0, description: 'Place longitude (set together with Latitude)' },
			{ displayName: 'Place Address', name: 'address', type: 'string', default: '', description: 'Street address of the place' },
			{ displayName: 'Place Name', name: 'locationName', type: 'string', default: '', description: 'Name of the place' },
		],
	},

	// ── Send Product ──
	{
		displayName: 'Product ID',
		name: 'productId',
		type: 'string',
		default: '',
		required: true,
		description: 'The ID of a visible product in this WhatsApp Business number\'s own catalog',
		displayOptions: { show: { resource: ['message'], operation: ['sendProduct'] } },
	},

	// ── Send Poll ──
	{
		displayName: 'Question',
		name: 'pollName',
		type: 'string',
		default: '',
		required: true,
		description: 'The poll question shown above the options',
		displayOptions: { show: { resource: ['message'], operation: ['sendPoll'] } },
	},
	{
		displayName: 'Options',
		name: 'pollOptions',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'Monday, Tuesday, Wednesday',
		description: 'Between 2 and 12 answer options, separated by commas',
		displayOptions: { show: { resource: ['message'], operation: ['sendPoll'] } },
	},
	{
		displayName: 'Selectable Count',
		name: 'pollSelectableCount',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 12 },
		default: 1,
		description: 'How many options a voter may pick. 1 = single-select.',
		displayOptions: { show: { resource: ['message'], operation: ['sendPoll'] } },
	},

	// ── Send Location ──
	{
		displayName: 'Latitude',
		name: 'latitude',
		type: 'number',
		typeOptions: { numberPrecision: 6 },
		default: 0,
		required: true,
		description: 'Latitude in decimal degrees (-90 to 90)',
		displayOptions: { show: { resource: ['message'], operation: ['sendLocation'] } },
	},
	{
		displayName: 'Longitude',
		name: 'longitude',
		type: 'number',
		typeOptions: { numberPrecision: 6 },
		default: 0,
		required: true,
		description: 'Longitude in decimal degrees (-180 to 180)',
		displayOptions: { show: { resource: ['message'], operation: ['sendLocation'] } },
	},
	{
		displayName: 'Additional Fields',
		name: 'locationOptions',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['message'], operation: ['sendLocation'] } },
		options: [
			{ displayName: 'Address', name: 'address', type: 'string', default: '', description: 'Street address shown under the pin' },
			{ displayName: 'Place Name', name: 'name', type: 'string', default: '', description: 'Place name shown on the pin' },
		],
	},

	// ── Send Contact ──
	{
		displayName: 'Contacts',
		name: 'contacts',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		default: {},
		required: true,
		description: 'The contact cards to send (1–10)',
		displayOptions: { show: { resource: ['message'], operation: ['sendContact'] } },
		options: [
			{
				displayName: 'Contact',
				name: 'contact',
				values: [
					{ displayName: 'Full Name', name: 'fullName', type: 'string', default: '', required: true, description: 'Display name on the card' },
					{
						displayName: 'Phone',
						name: 'phone',
						type: 'string',
						default: '',
						required: true,
						description: 'Phone number in full international format including the country code',
					},
					{ displayName: 'Organization', name: 'organization', type: 'string', default: '', description: 'Optional company name' },
				],
			},
		],
	},

	// ── Get Poll Results ──
	// No Chat ID: a poll is addressed by its message ID alone.
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		default: '',
		required: true,
		description: 'The poll message to read results for — the message ID returned by Send Poll (or carried on a Poll Vote trigger event)',
		displayOptions: { show: { resource: ['message'], operation: ['getPollResults'] } },
	},

	// ── React ──
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		default: '',
		required: true,
		description: 'The message to react to. Pass a message ID from a Trigger event, Search, or an earlier send.',
		displayOptions: { show: { resource: ['message'], operation: ['react'] } },
	},
	{
		displayName: 'Emoji',
		name: 'emoji',
		type: 'string',
		default: '',
		placeholder: '👍',
		description: 'A single emoji. Leave empty to remove your existing reaction.',
		displayOptions: { show: { resource: ['message'], operation: ['react'] } },
	},

	// ── Edit / Delete for Everyone / Pin ──
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		default: '',
		required: true,
		description: 'A message YOUR account sent — the message ID returned by the send (or carried on a Message Sent trigger event)',
		displayOptions: { show: { resource: ['message'], operation: ['edit', 'revoke'] } },
	},
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		default: '',
		required: true,
		description: 'The message to pin — yours or theirs. Pass a message ID from a Trigger event, Search or an earlier send.',
		displayOptions: { show: { resource: ['message'], operation: ['pin'] } },
	},
	{
		displayName: 'New Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		required: true,
		description: 'The complete new text (≤4096 chars) — it replaces the old text, it is not appended',
		displayOptions: { show: { resource: ['message'], operation: ['edit'] } },
	},
	{
		displayName: 'Pinned',
		name: 'pinned',
		type: 'boolean',
		default: true,
		description: 'Whether to pin the message. Turn off to unpin it.',
		displayOptions: { show: { resource: ['message'], operation: ['pin'] } },
	},
	{
		displayName: 'Duration',
		name: 'pinDuration',
		type: 'options',
		default: '7d',
		description: 'How long the message stays pinned',
		options: [
			{ name: '24 Hours', value: '24h' },
			{ name: '7 Days', value: '7d' },
			{ name: '30 Days', value: '30d' },
		],
		displayOptions: { show: { resource: ['message'], operation: ['pin'], pinned: [true] } },
	},

	// ── Mark Read ──
	{
		displayName: 'Message IDs',
		name: 'messageIds',
		type: 'string',
		default: '',
		placeholder: 'ABC123, DEF456',
		description: 'Comma-separated message IDs to acknowledge. Leave empty to mark everything unread in the chat as read.',
		displayOptions: { show: { resource: ['message'], operation: ['markRead'] } },
	},

	// ── Send Typing ──
	{
		displayName: 'State',
		name: 'presenceState',
		type: 'options',
		default: 'composing',
		description: 'Which indicator to show, or Paused to clear it',
		options: [
			{ name: 'Composing (Typing…)', value: 'composing' },
			{ name: 'Paused (Clear)', value: 'paused' },
			{ name: 'Recording (Recording Audio…)', value: 'recording' },
		],
		displayOptions: { show: { resource: ['message'], operation: ['sendTyping'] } },
	},

	// ── Search / List ──
	{
		displayName: 'Filters',
		name: 'searchFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { resource: ['message'], operation: ['search'] } },
		options: [
			{ displayName: 'Chat ID', name: 'chatId', type: 'string', default: '', description: 'Restrict to one chat (phone digits or group JID)' },
			{ displayName: 'Search Text', name: 'search', type: 'string', default: '', description: 'Full-text search across messages' },
			{ displayName: 'After Timestamp (Ms)', name: 'afterTs', type: 'number', default: 0, description: 'Return only messages after this Unix-ms timestamp. Use as a poll cursor to fetch new arrivals since the last run (pass the newest timestamp you saw); 0 returns everything.' },
		],
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: ['message'], operation: ['search'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { resource: ['message'], operation: ['search'], returnAll: [false] } },
	},

	// ── Get AI Context ──
	{
		displayName: 'Options',
		name: 'aiContextOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: ['message'], operation: ['getAiContext'] } },
		options: [
			{
				displayName: 'Before Timestamp (Unix Ms)',
				name: 'beforeTs',
				type: 'number',
				default: 0,
				description:
					'Exclude messages at/after this unix-ms. Pass the trigger message timestamp to drop the just-arrived message from the context.',
			},
			{
				displayName: 'Format',
				name: 'format',
				type: 'options',
				default: 'both',
				description: 'Which shape to return',
				options: [
					{ name: 'Both', value: 'both' },
					{ name: 'Messages Only', value: 'messages' },
					{ name: 'Transcript Only', value: 'transcript' },
				],
			},
			{
				displayName: 'Include Timestamps',
				name: 'includeTimestamps',
				type: 'boolean',
				default: false,
				description: 'Whether to prefix each transcript line with an ISO timestamp',
			},
			{
				displayName: 'Max Messages',
				name: 'maxMessages',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 500 },
				default: 50,
				description: 'Most-recent messages to consider (newest first)',
			},
			{
				displayName: 'Max Tokens',
				name: 'maxTokens',
				type: 'number',
				typeOptions: { minValue: 100, maxValue: 32000 },
				default: 4000,
				description: 'Approximate token budget for the included window',
			},
			{
				displayName: 'Order',
				name: 'order',
				type: 'options',
				default: 'oldest',
				description: 'Order of the returned messages/transcript',
				options: [
					{ name: 'Oldest First (Chronological)', value: 'oldest' },
					{ name: 'Newest First', value: 'newest' },
				],
			},
		],
	},
];
