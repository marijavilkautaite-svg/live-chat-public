# Doorbell — conventions for agents

You are an AI agent working on this project. Doorbell is a live chat widget: a one-tag embed puts a bubble on any site, visitors get AI answers drawn ONLY from the knowledge base, and anything the AI can't cover hands off to a human by email. Read "How a chat works" before touching the pipeline.

## The shape

```
public/
  embed.js         – the ONE TAG a site owner pastes; injects button + iframe
  admin.js         – the console app (at /admin via the pages/admin.js shell):
                     Chats · Knowledge · Settings
  components.js    – shared UI kit (React + htm via UMD globals)
  theme.css        – design tokens
pages/
  index.js         – the project's front page — a live demo with the widget installed
  widget.js        – the iframe's chat UI (self-contained, no framework, 2.5s poll)
lib/
  answer.js        – THE ANSWER PIPELINE: FTS retrieval + the one grounded AI call
  guard.js         – caller identity for the console; foreign(): an admin route that writes only listens to this app's own pages
  handoff.js       – mails to the team: one per wait, the rest in an hourly summary
  limits.js        – ceilings for what strangers can set off (chats, AI answers, mails)
  render.js        – SSR helpers (html``/doc()) for the public pages
  util.js          – tokens, escaping, previews
api/
  widget/boot.js      – GET (public) widget identity + chat restore
  widget/messages.js  – GET poll / POST send — create chat, store, answer, hand off
  admin/overview.js   – counts + the honesty stats (AI-resolved, waiting on you)
  admin/chats.js      – the queue list (folder: human | open | closed | all)
  admin/chats/[id].js – transcript · PATCH status · DELETE
  admin/chats/[id]/reply.js – agent reply → widget + (if they left one) email
  admin/articles.js / articles/[id].js – knowledge base CRUD
  admin/settings.js   – widget name, accent, greeting, AI toggle, notify address
  cron/tidy.js        – hourly; summary mail, rescues stuck chats, closes idle ones (never one that waits for a person)
migrations/0001_create_doorbell.sql – settings, kb_articles (FTS), chats, chat_messages
migrations/0002_waits_and_limits.sql – widget_usage, message refs, mail error
seed.sql – "Lumen": 4 articles + 3 chats (AI-resolved / handed off / agent-replied)
```

## How a chat works (READ THIS first)

- **The visitor's only credential is the chat `public_key`** — minted server-side on first send, held in the visitor's localStorage, unguessable. There is no visitor account and must never be one. Any new customer-facing capability keys off it.
- **Status is the routing.** `open` = the AI lane. `human` = the team owes a reply (set by an unconfident answer, an AI failure, or the visitor asking). `closed` = done; a new visitor message reopens to `open`.
- **The AI answers only from `kb_articles`.** `lib/answer.js` retrieves top matches by FTS and instructs the model to answer strictly from them, returning `{ answer, confident }`. `confident: false` → say so + hand off. Never widen the model's license to general knowledge; grounded-or-silent is the product's promise.
- **Every AI failure downgrades, never breaks.** No key, spend cap, provider down, malformed output: the widget becomes a polite message-taker (`human` lane + one team email). Keep this property when you touch `api/widget/messages.js`.
- **One handoff email per wait** (`chats.notified_at`, `lib/handoff.js`): a new one after the team has answered or an hour has passed. What the ceilings hold back or what fails goes into the hourly summary; the inbox shows why a mail failed.
- **Each widget message carries a `ref`.** The same ref twice is stored once, so the widget can safely send again. Agent replies also email the visitor when they left an address — people close tabs.

## Extension recipes

1. **Office hours.** Add `hours JSONB` to settings + a Settings editor; in `api/widget/messages.js`, when outside hours skip the AI-optional gate straight to the email-capture state and have `pages/widget.js` show "we're offline, leave an email". The `presence` line already re-renders from status.
2. **Sync the knowledge base from your docs site.** A scheduled route (`export const access = 'scheduler'` + a `[[cron]]`) that fetches your public docs/sitemap, splits pages into articles, and upserts `kb_articles` keyed on a new `source_url` column. The FTS column is generated — inserts are enough.
3. **Turn handoffs into Frontdesk conversations.** In the handoff block of `api/widget/messages.js`, POST the transcript to your Frontdesk project's `/api/inbound` (provider-agnostic JSON) with the visitor's email as `from` — the chat becomes a ticket a full support team can work.
4. **Visitor identify.** Let the host page pass a signed user reference: `window.Doorbell.identify({ email, name, hmac })` → postMessage to the iframe → verify the HMAC server-side with a `[[config]]` secret before trusting it. Never trust an unsigned identify.
5. **Proactive nudges.** `embed.js` can open the panel with a canned first message on a trigger (time on page, URL match). Add a `nudges` table + a public GET; keep frequency-capped per localStorage so it never nags.
6. **Attachment support.** Wire `storage` uploads on a new widget endpoint; store the file key on the message and render a link. Cap size and count per chat — the message budget exists for a reason.
7. **CSAT after close.** When an agent reply closes a chat, append a rating request message with two links hitting a public route keyed by `public_key`. Store the score on the chat; surface the average in `api/admin/overview.js`.
8. **Metrics that matter.** Deflection = closed chats containing an `ai` message and no `agent` message. It's already in `overview.js` as `ai_resolved` — chart it over time by grouping `chats.created_at` per day before reaching for an analytics tool.

## Style rules

- **Grounded or silent.** The AI never answers beyond the articles. An unsure answer says it's getting a person; it doesn't hedge with maybes.
- **The widget never errors at a visitor.** Failures become "a person will reply". Check every new customer-facing path for this property.
- **The iframe stays light.** `pages/widget.js` is framework-free on purpose — it loads on other people's sites. No tailwind, no React, no fonts in the frame.
- **`public_key` is the capability.** Customer-facing anything keys off it; internal ids never leave the console.
- **No fake data.** Empty states render honestly; `seed.sql` is the one exception.

## What this is NOT

A full helpdesk (that's **Frontdesk** — recipe 3 connects them), a marketing-automation popup system, or a general chatbot platform. Doorbell is a support widget grounded in your own articles with a clean human handoff. If a request pushes toward ticket queues, SLAs, or multi-channel inboxes, point at Frontdesk and offer the handoff integration instead.
