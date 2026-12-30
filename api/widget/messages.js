// The widget's one working endpoint — poll and send.
//
//   GET  ?chat=<key>&after=<id>   → new messages + current status (the poll)
//   POST { chat?, body?, ref?, email?, want_human?, page_url? }   ref: the widget's own id for this message
//        → append a visitor message (creating the chat on first send), run
//          the AI answer pass, and/or hand off to a human.
//
// The pipeline on a visitor message, in order:
//   1. store it
//   2. if the chat is 'open' and AI is on → retrieve top articles, ask for a
//      grounded answer; confident answers post as role 'ai' with citations
//   3. anything else (no key, not confident, AI down, or already 'human')
//      → status 'human' + a mail to the team (lib/handoff.js)
//
// Anyone on the web can call this, so there are ceilings per visitor and in
// all (lib/limits.js). Above the one for AI answers a person gets the chat.
//
// Nothing here trusts the visitor beyond their unguessable chat key, and an
// AI failure can only ever downgrade to "a person will reply".

import { db, ai } from 'hatchable';
import { searchArticles, aiAnswer } from 'lib/answer.js';
import { randomRef, preview, isEmail } from 'lib/util.js';
import { notifyTeam } from 'lib/handoff.js';
import { take, visitorId } from 'lib/limits.js';

export const access = 'public';
export const methods = ['GET', 'POST'];

export default async function (req, res) {
  if (req.method === 'GET') return poll(req, res);
  return send(req, res);
}

async function poll(req, res) {
  const key = String(req.query.chat || '').slice(0, 64);
  const after = Math.max(0, parseInt(req.query.after, 10) || 0);
  if (!key) return res.status(400).json({ error: 'chat key required' });

  const chat = (await db.query(`SELECT id, status FROM chats WHERE public_key = $1`, [key])).rows[0];
  if (!chat) return res.status(404).json({ error: 'unknown chat' });

  const messages = (await db.query(
    `SELECT id, role, author, body, client_ref, created_at FROM chat_messages
      WHERE chat_id = $1 AND id > $2 ORDER BY id ASC LIMIT 50`,
    [chat.id, after],
  )).rows;
  res.json({ status: chat.status, messages });
}

async function send(req, res) {
  const b = req.body || {};
  let body = String(b.body || '').trim().slice(0, 4000);
  const wantHuman = b.want_human === true;
  const address = String(b.email || '').trim();
  const visitorEmail = address.length <= 254 && isEmail(address) ? address.toLowerCase() : null;
  if (!body && !wantHuman && !visitorEmail) return res.status(400).json({ error: 'Nothing to do.' });

  const settings = (await db.query(`SELECT * FROM settings WHERE id = 1`)).rows[0];

  const ref = /^[0-9a-f]{32}$/.test(b.ref || '') ? b.ref : null;
  const who = await visitorId(req);

  let key = String(b.chat || '').slice(0, 64);

  // Sent again because the answer got lost: it is stored already. A wish for a
  // person that came along still counts.
  if (body && ref) {
    const known = (await db.query(
      `SELECT c.public_key, c.status FROM chat_messages m JOIN chats c ON c.id = m.chat_id WHERE m.client_ref = $1`, [ref],
    )).rows[0];
    if (known && !wantHuman) return res.status(201).json({ chat: known.public_key, status: known.status, messages: [], repeat: true });
    if (known) { body = ''; key = known.public_key; }
  }
  // The widget has no chat yet, but earlier messages whose answer got lost. If one
  // did arrive, this one belongs in the same chat.
  const refs = (Array.isArray(b.refs) ? b.refs : []).slice(-20).filter((r) => /^[0-9a-f]{32}$/.test(r));
  if (!key && refs.length) {
    key = (await db.query(
      `SELECT c.public_key FROM chat_messages m JOIN chats c ON c.id = m.chat_id WHERE m.client_ref = ANY($1) ORDER BY m.id DESC LIMIT 1`, [refs],
    )).rows[0]?.public_key || '';
  }
  if (!(await take('post', who))) return res.status(429).json({ error: 'That was a lot of messages. Please try again later.' });

  // Find or create the chat. The key is minted server-side on first contact
  // and becomes the visitor's capability from then on.
  let chat = null;
  if (key) chat = (await db.query(`SELECT * FROM chats WHERE public_key = $1`, [key])).rows[0];
  const created = !chat;
  if (!chat) {
    if (!(await take('chat', who))) return res.status(429).json({ error: 'Too many new chats right now. Please try again later.' });
    chat = (await db.query(
      `INSERT INTO chats (public_key, page_url) VALUES ($1, $2) RETURNING *`,
      [randomRef(12), String(b.page_url || '').slice(0, 500) || null],
    )).rows[0];
    chat.visitor_label = 'Visitor #' + (100 + Number(chat.id));
    await db.query(`UPDATE chats SET visitor_label = $2 WHERE id = $1`, [chat.id, chat.visitor_label]);
  }

  // A chat has a message budget — the widget is support, not storage. Leaving
  // an address or asking for a person still works.
  const { c: msgCount } = (await db.query(
    `SELECT count(*) c FROM chat_messages WHERE chat_id = $1`, [chat.id],
  )).rows[0];
  if (body && Number(msgCount) > 200) return res.status(429).json({ error: 'This chat is full — please start a new one.', full: true });

  if (visitorEmail && chat.email !== visitorEmail) {
    await db.query(`UPDATE chats SET email = $2 WHERE id = $1`, [chat.id, visitorEmail]);
    chat.email = visitorEmail;
  }

  const out = { chat: chat.public_key, status: chat.status, messages: [] };

  if (body) {
    // One statement, so the message and the state of its chat can't come apart.
    // A closed chat that hears from its visitor again re-opens (to the AI lane);
    // decided in the database, because the team may be answering right now.
    const stored = (await db.query(
      `WITH stored AS (
         INSERT INTO chat_messages (chat_id, role, body, client_ref) VALUES ($1, 'visitor', $2, $3)
         ON CONFLICT (client_ref) DO NOTHING RETURNING id, role, author, body, client_ref, created_at
       ), moved AS (
         UPDATE chats SET last_message_at = now(), last_message_preview = $4, last_message_role = 'visitor',
                status = CASE WHEN status = 'closed' THEN 'open' ELSE status END
          WHERE id = $1 AND EXISTS (SELECT 1 FROM stored) RETURNING status
       ) SELECT stored.*, moved.status AS chat_status FROM stored, moved`,
      [chat.id, body, ref, preview(body)],
    )).rows[0];
    if (!stored) { // the same message, sent twice at once: go on with the one that is stored
      if (created) await db.query(`DELETE FROM chats WHERE id = $1`, [chat.id]);
      return send(req, res);
    }
    const { chat_status, ...message } = stored;
    chat.status = chat_status;
    out.messages.push(message);
  } else if (wantHuman && (chat.status !== 'human' || chat.last_message_role === 'agent')) {
    // The wait starts now, also when the last word was the team's.
    await touch(chat.id, 'Asked for a person', 'visitor');
  }

  // ── the answer pass ──
  let handoff = wantHuman;
  if (body && !wantHuman && chat.status === 'open') {
    if (settings.ai_enabled && await take('ai', who)) {
      try {
        const history = (await db.query(
          `SELECT role, body FROM chat_messages WHERE chat_id = $1 ORDER BY id DESC LIMIT 6`,
          [chat.id],
        )).rows.reverse().map((m) => `${m.role.toUpperCase()}: ${m.body.slice(0, 500)}`).join('\n');

        const articles = await searchArticles(db, body);
        const { answer, confident } = await aiAnswer(ai, {
          widgetName: settings.widget_name, question: body, history, articles,
        });

        const aiMsg = (await db.query(
          `INSERT INTO chat_messages (chat_id, role, body, meta) VALUES ($1, 'ai', $2, $3)
           RETURNING id, role, author, body, meta, created_at`,
          [chat.id, answer, JSON.stringify({ article_ids: articles.map((a) => a.id), articles: articles.map((a) => a.title), confident })],
        )).rows[0];
        out.messages.push(aiMsg);
        await touch(chat.id, answer, 'ai');
        if (!confident) handoff = true;
      } catch (e) {
        // No key, spend cap, provider down, malformed output — the widget
        // never shows an error, it just becomes a message-taker.
        console.error('ai answer skipped', e?.message);
        handoff = true;
      }
    } else {
      handoff = true;
    }
  }

  // ── human handoff: flip status, and tell the team about every wait ──
  if (handoff && chat.status !== 'human') {
    await db.query(`UPDATE chats SET status = 'human' WHERE id = $1`, [chat.id]);
    chat.status = 'human';
  }
  if (chat.status === 'human' && (body || handoff)) await notifyTeam(settings, chat, who);

  out.status = chat.status;
  res.status(201).json(out);
}

async function touch(chatId, text, role) {
  await db.query(
    `UPDATE chats SET last_message_at = now(), last_message_preview = $2, last_message_role = $3 WHERE id = $1`,
    [chatId, preview(text), role],
  );
}
