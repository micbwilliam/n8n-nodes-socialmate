# Send WooCommerce order confirmations on WhatsApp with SocialMate

Creator Hub listing text. The Creator portal writes the final title and description itself; use this as the
source it draws from, and as the text for the portal's form fields.

**Workflow file:** [`woocommerce-order-confirmation-whatsapp.json`](woocommerce-order-confirmation-whatsapp.json)
**SocialMate tier:** Free (one Send Text per order)

## Description

When a WooCommerce order is paid (or is waiting for a bank transfer), this workflow sends the customer a
WhatsApp confirmation from the shop's own number: their order number, what they bought and the total.

**How it works**
1. The WooCommerce Trigger fires on every order update. Most orders are created as *pending payment* and only
   later marked *processing*, so the workflow waits for the statuses you choose instead of firing on creation.
2. A filter keeps orders with a billing phone and a confirm-worthy status.
3. Remove Duplicates remembers each order ID, so one order gets one message however often WooCommerce updates it.
4. A Code step turns the phone the customer typed into a full international number using your default country code.
5. SocialMate sends the message through its anti-ban pipeline (rate limits, jitter, warming for new numbers).

**Who it is for:** shop owners and the freelancers who build their stores and want WhatsApp confirmations
without the WhatsApp Business API.

## Categories

E-commerce · Customer communication (pick the closest from the portal's list)

## Required credentials

- **WooCommerce API** (on the trigger, which registers the store webhook for you)
- **SocialMate API**: Server URL + API key from the SocialMate app (**API & Integrations**)

## Community node

`n8n-nodes-socialmate` (tested with v2.10.0 on n8n 2.26.7). Not verified yet, so the template needs
self-hosted n8n. Install: **Settings → Community Nodes → `n8n-nodes-socialmate`**
([n8n docs](https://docs.n8n.io/integrations/community-nodes/installation/)).

## Setup steps

1. Install the community node and run SocialMate (desktop app or headless server) with a linked WhatsApp number.
2. Create the SocialMate API credential. Leave **Account** empty if the key is bound to one number.
3. Add your WooCommerce credential to **Order updated in WooCommerce**.
4. In **Settings**, set `shop_name`, `default_country_code` (digits only) and `confirm_statuses`.
5. Activate, then place a test order with your own phone number.

## Notes for reviewers and buyers

- One message per order, to the customer who placed it. SocialMate's limiter paces sends (Free: 10/min,
  30/h, 200/day; Pro: 30/min, 100/h, 500/day). It is linked-device automation, not the official API:
  pacing lowers the risk of a ban, it does not remove it.
- An order confirmation goes to someone who has not written to you on WhatsApp yet, so it counts as a cold
  send: on a newly linked number SocialMate's warming caps those for the first 72 hours (replies are never
  capped), and on Free a send refused by the limiter is not queued for later. Link the shop's number a few
  days before go-live.
- No secrets, IDs or pinned data are in the file. Screenshot: add a canvas image when submitting (required
  for templates that use community nodes).
