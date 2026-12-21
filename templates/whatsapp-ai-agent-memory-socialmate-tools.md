# Answer WhatsApp messages with an AI agent that remembers each customer (SocialMate)

Creator Hub listing text. The Creator portal writes the final title and description itself; use this as the
source it draws from, and as the text for the portal's form fields.

**Workflow file:** [`whatsapp-ai-agent-memory-socialmate-tools.json`](whatsapp-ai-agent-memory-socialmate-tools.json)
**SocialMate tier:** Free for the reply loop; the two memory tools need Pro

## Description

An n8n AI Agent that answers incoming WhatsApp messages from your business facts, with memory per customer:
short-term memory of the last turns, the full chat history stored in SocialMate, and the customer's name and
notes saved on their contact.

**How it works**
1. The SocialMate Trigger fires for each incoming message; group chats and empty messages are skipped.
2. A typing indicator shows while the agent works.
3. The AI Agent (any chat model) answers from the facts in **Settings**. It has two SocialMate tools:
   `Get_Conversation_History` (Get AI Context: the chat's transcript) and `Save_Customer_Details`
   (Contact → Update: name and a note). The chat is fixed by the trigger; the model never chooses a recipient.
4. The answer is sent to the same chat and the message is marked read.

**Native alternative:** SocialMate Pro also includes a built-in Claude Agent per WhatsApp number (your choice
of model) with hand-off to a person, approvals and budget caps, configured in the app with no n8n. This
template is for builders who want the agent logic in their own n8n.

## Categories

AI · AI chatbot · Customer support (pick the closest from the portal's list)

## Required credentials

- **OpenAI** (or swap the model node for any chat model n8n supports)
- **SocialMate API**: Server URL + API key from the SocialMate app (**API & Integrations**)

## Community node

`n8n-nodes-socialmate` (tested with v2.10.0 on n8n 2.26.7). Not verified yet, so the template needs
self-hosted n8n, with `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true` so a community node can be an AI tool.
Install: **Settings → Community Nodes → `n8n-nodes-socialmate`**
([n8n docs](https://docs.n8n.io/integrations/community-nodes/installation/)).

## Setup steps

1. Set `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true` on n8n and install the community node.
2. Create the SocialMate API credential and select it on all five SocialMate nodes.
3. Add your OpenAI credential to **OpenAI chat model**.
4. In **Settings**, replace `business_name`, `business_facts` and `handoff_line` with your own.
5. Activate and message your number from another phone. On SocialMate Free, delete the two tool nodes.

## Notes for reviewers and buyers

- One reply per incoming message, into the chat that wrote. Every send is paced by SocialMate's limiter
  (Free: 10/min, 30/h, 200/day; Pro: 30/min, 100/h, 500/day). It is linked-device automation, not the
  official API: pacing lowers the risk of a ban, it does not remove it.
- Some n8n versions hand an agent an empty result from community-node tools
  ([n8n#26202](https://github.com/n8n-io/n8n/issues/26202)); upgrade n8n if the tools return nothing.
- No secrets, IDs or pinned data are in the file. Screenshot: add a canvas image when submitting.
