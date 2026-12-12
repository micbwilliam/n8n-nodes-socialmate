import type { INodeProperties } from 'n8n-workflow';

export const statusOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['status'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getMany',
				action: 'Get many statuses',
				description:
					'Lists the WhatsApp Statuses (stories) contacts posted, newest first — one item per status with its author (authorId phone number, authorJid), kind (personal, or group for a status posted to a group), type (text, image, video, audio), body (the text or the media caption), mimetype and postedAt (Unix ms). Use it to see what a supplier or customer announced, e.g. new stock. Read-only: it never marks a status as viewed, so the author never sees that you looked. Free reads the last 24 hours (a status\'s life on WhatsApp); Pro reads the 30-day archive. To react to each new one as it arrives, use the SocialMate Trigger\'s Status Received event (Pro).',
			},
		],
		default: 'getMany',
	},
];

export const statusFields: INodeProperties[] = [
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { resource: ['status'], operation: ['getMany'] } },
	},
	{
		displayName: 'Options',
		name: 'statusOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: ['status'], operation: ['getMany'] } },
		options: [
			{
				displayName: 'Since (Ms)',
				name: 'since',
				type: 'number',
				typeOptions: { minValue: 0 },
				default: 0,
				description:
					'Return only statuses posted at or after this Unix-ms timestamp. Use as a poll cursor (pass the newest postedAt you saw). It can narrow your tier\'s window, never widen it; 0 returns the whole window.',
			},
		],
	},
];
