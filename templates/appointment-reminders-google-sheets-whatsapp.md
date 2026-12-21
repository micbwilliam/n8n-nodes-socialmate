# Queue WhatsApp appointment reminders from Google Sheets with SocialMate

Creator Hub listing text. The Creator portal writes the final title and description itself; use this as the
source it draws from, and as the text for the portal's form fields.

**Workflow file:** [`appointment-reminders-google-sheets-whatsapp.json`](appointment-reminders-google-sheets-whatsapp.json)
**SocialMate tier:** Pro (uses the SocialMate queue)

## Description

Reads a Google Sheet of bookings every hour and schedules a personal WhatsApp reminder for each one,
24 hours before the appointment (configurable), sent from the business's own number.

**How it works**
1. A Schedule Trigger runs every hour and reads the `Bookings` tab.
2. A Code step parses each booking in your time zone, skips cancelled and past rows, and keeps the ones whose
   reminder falls due before the next run. Bookings made less than 24 hours ahead are reminded straight away.
3. Remove Duplicates keys each booking on phone + time, so it is reminded once even though the sheet is read hourly.
4. SocialMate **Queue → Enqueue Message** holds each reminder until its exact time and sends it through the
   anti-ban pipeline, one personal message at a time. Nothing is sent in a fast loop.

**Who it is for:** clinics, salons, consultants, tutors and the builders who set up their booking stack.

## Categories

Productivity · Customer communication (pick the closest from the portal's list)

## Required credentials

- **Google Sheets** (OAuth2 or service account)
- **SocialMate API**: Server URL + API key from the SocialMate app (**API & Integrations**); **Pro** licence

## Community node

`n8n-nodes-socialmate` (tested with v2.10.0 on n8n 2.26.7). Not verified yet, so the template needs
self-hosted n8n. Install: **Settings → Community Nodes → `n8n-nodes-socialmate`**
([n8n docs](https://docs.n8n.io/integrations/community-nodes/installation/)).

## Setup steps

1. Create a spreadsheet with a tab named `Bookings` and the columns `name`, `phone`, `appointment_at`
   (for example `2026-12-22 15:30`, in your time zone), `service`, `status`.
2. Add your Google Sheets credential to **Read bookings** and pick the spreadsheet.
3. Create the SocialMate API credential. Leave **Account** empty if the key is bound to one number.
4. In **Settings**, set `business_name`, `timezone` (IANA name, e.g. `Europe/London`), `hours_before` and
   `default_country_code`.
5. Activate. Write `cancelled` in a row's `status` to stop its reminder.

## Notes for reviewers and buyers

- Only for people who booked with you. Each reminder names the person, the service and the time, so every
  message is individual. SocialMate's limiter paces the queue (Pro: 30/min, 100/h, 500/day) and warms a
  new number gently. It is linked-device automation, not the official API: pacing lowers the risk of a ban,
  it does not remove it.
- On SocialMate Free the Enqueue node answers 402 (the queue is Pro).
- No secrets, IDs or pinned data are in the file. Screenshot: add a canvas image when submitting.
