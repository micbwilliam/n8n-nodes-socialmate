# Welcome website leads on WhatsApp and log them to Google Sheets with SocialMate

Creator Hub listing text. The Creator portal writes the final title and description itself; use this as the
source it draws from, and as the text for the portal's form fields.

**Workflow file:** [`website-lead-whatsapp-welcome-google-sheets.json`](website-lead-whatsapp-welcome-google-sheets.json)
**SocialMate tier:** Free (the optional contact-enrichment step needs Pro)

## Description

Turns a website form submission into a WhatsApp conversation within seconds: leads who ticked "message me on
WhatsApp" get a welcome from the business's own number, and every lead is logged in a Google Sheet.

**How it works**
1. Any form that can POST (WordPress, Webflow, Typeform, a custom page) sends the lead to the Webhook.
2. A Code step tidies the fields, reads the consent checkbox and turns the phone into an international number.
3. With consent and a usable number: SocialMate sends one welcome message, then saves the lead's name, email,
   note and tags on the SocialMate contact (Pro; on Free the step is skipped and the flow carries on).
4. Every lead, messaged or not, is appended to the `Leads` tab with a `whatsapp_status` that says why.

**Who it is for:** agencies and freelancers who run lead capture for clients and want a faster first reply
than email, without the WhatsApp Business API.

## Categories

Lead generation · CRM · Marketing (pick the closest from the portal's list)

## Required credentials

- **Google Sheets** (OAuth2 or service account)
- **SocialMate API**: Server URL + API key from the SocialMate app (**API & Integrations**)

## Community node

`n8n-nodes-socialmate` (tested with v2.10.0 on n8n 2.26.7). Not verified yet, so the template needs
self-hosted n8n. Install: **Settings → Community Nodes → `n8n-nodes-socialmate`**
([n8n docs](https://docs.n8n.io/integrations/community-nodes/installation/)).

## Setup steps

1. Point your form at the Webhook's Production URL (POST, JSON or form-encoded) with the fields `name`,
   `phone`, `email`, `message`, `whatsapp_consent`.
2. Create the SocialMate API credential. Leave **Account** empty if the key is bound to one number.
3. Add your Google Sheets credential to **Add lead to the sheet**, pick the spreadsheet, and give it a tab
   named `Leads` with the headers `name`, `phone`, `email`, `message`, `whatsapp_status`, `received_at`.
4. In **Settings**, set `business_name` and `default_country_code`.
5. Activate and submit a test lead with your own number.

## Notes for reviewers and buyers

- Messages only people who asked for it (the consent checkbox). A first message to a new contact counts as
  cold outreach for a newly linked number, so SocialMate's warming caps those for the first days; replies
  are never capped. Rate limits: Free 10/min, 30/h, 200/day; Pro 30/min, 100/h, 500/day. It is
  linked-device automation, not the official API: pacing lowers the risk of a ban, it does not remove it.
- No secrets, IDs or pinned data are in the file. Screenshot: add a canvas image when submitting.
