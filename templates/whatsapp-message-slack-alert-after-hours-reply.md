# Alert your team in Slack about new WhatsApp messages and reply after hours with SocialMate

Creator Hub listing text. The Creator portal writes the final title and description itself; use this as the
source it draws from, and as the text for the portal's form fields.

**Workflow file:** [`whatsapp-message-slack-alert-after-hours-reply.json`](whatsapp-message-slack-alert-after-hours-reply.json)
**SocialMate tier:** Free

## Description

Puts every customer WhatsApp message in front of the team in Slack, and answers customers who write outside
opening hours with one polite away message per day.

**How it works**
1. The SocialMate Trigger fires for each incoming WhatsApp message (it registers its own signed webhook in
   SocialMate when the workflow is activated).
2. Group chats are skipped.
3. Slack gets the sender's name, number and message (or its type, for a photo or voice note).
4. In parallel, an IF checks your opening days and hours in your time zone. Outside them, Remove Duplicates
   lets one away message per chat per day through, and SocialMate sends it into the same chat.

**Who it is for:** small teams that answer WhatsApp from a shared number, and the builders who set that up.

## Categories

Customer support · Communication (pick the closest from the portal's list)

## Required credentials

- **Slack** (bot token or OAuth2)
- **SocialMate API**: Server URL + API key from the SocialMate app (**API & Integrations**); an admin-scope
  key lets the trigger register its webhook

## Community node

`n8n-nodes-socialmate` (tested with v2.10.0 on n8n 2.26.7). Not verified yet, so the template needs
self-hosted n8n. Install: **Settings → Community Nodes → `n8n-nodes-socialmate`**
([n8n docs](https://docs.n8n.io/integrations/community-nodes/installation/)).

## Setup steps

1. Create the SocialMate API credential and select it on the trigger and on **Send away message**.
2. Make sure the SocialMate server can reach n8n's webhook URL (same machine, LAN or a public n8n).
3. Add your Slack credential to **Alert the team in Slack** and pick the channel.
4. In **Settings**, set `timezone`, `opening_hour`, `closing_hour`, `open_days` (1 = Monday … 7 = Sunday) and
   `away_message`.
5. Activate and send your number a WhatsApp message from another phone.

## Notes for reviewers and buyers

- Replies only to people who just wrote in, at most once per chat per day. On SocialMate Free, webhooks deliver
  up to 100 message events per endpoint per UTC day and Free allows 2 webhook endpoints; Pro has no daily
  cap. Every send is paced by SocialMate's limiter.
- No secrets, IDs or pinned data are in the file. Screenshot: add a canvas image when submitting.
