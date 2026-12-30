// An agent replies to a chat. The message lands in the widget on the
// visitor's next poll (2.5s), and when the visitor left an email we ALSO
// send it there — people close tabs, and "we replied in the widget you no
// longer have open" is not a reply.

import { db, email } from 'hatchable';
import { caller, foreign } from 'lib/guard.js';
import { escapeHtml } from 'lib/util.js';

export const access = 'admin';
export const methods = ['POST'];

export default async function (req, res) {
  if (foreign(req, res)) return;
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ error: 'Bad id.' });

  const body = String((req.body && req.body.body) || '').trim();
  if (!body) return res.status(400).json({ error: 'Reply cannot be empty.' });
  if (body.length > 8000) return res.status(400).json({ error: 'Reply is too long.' });

  const chat = (await db.query(`SELECT * FROM chats WHERE id = $1`, [id])).rows[0];
  if (!chat) return res.status(404).json({ error: 'Not found.' });

  const me = caller(req);
  const message = (await db.query(
    `INSERT INTO chat_messages (chat_id, role, author, body)
     VALUES ($1, 'agent', $2, $3) RETURNING id, role, author, body, created_at`,
    [id, me.name, body],
  )).rows[0];
  await db.query(
    `UPDATE chats SET last_message_at = now(), last_message_preview = $2, last_message_role = 'agent' WHERE id = $1
        AND NOT EXISTS (SELECT 1 FROM chat_messages WHERE chat_id = $1 AND role = 'visitor' AND id > $3)`,
    [id, body.slice(0, 140), message.id],
  );

  // Replying settles the handoff; the chat closes unless asked otherwise. Before
  // the mail goes out: a visitor who writes meanwhile must reopen the chat.
  // Something the visitor wrote that this page had not shown yet keeps it open.
  const seen = parseInt(req.body && req.body.seen_id, 10);
  const unseen = seen ? (await db.query(
    `SELECT 1 FROM chat_messages WHERE chat_id = $1 AND role = 'visitor' AND id > $2 AND id < $3 LIMIT 1`, [id, seen, message.id],
  )).rows.length > 0 : false;
  if (unseen) await db.query(`UPDATE chats SET last_message_role = 'visitor' WHERE id = $1`, [id]);
  const nextStatus = (req.body && req.body.keep_open) || unseen ? 'human' : 'closed';
  let updated = (await db.query(
    `UPDATE chats SET status = CASE WHEN EXISTS (SELECT 1 FROM chat_messages WHERE chat_id = $1 AND role = 'visitor' AND id > $3) THEN status ELSE $2 END
      WHERE id = $1 RETURNING *`, [id, nextStatus, message.id],
  )).rows[0];

  // The visitor may have written in the very moment the lines above waited for
  // this chat: they could not see it, a new statement can. It must not be left
  // in a closed or answered chat.
  updated = (await db.query(
    `UPDATE chats c SET status = CASE WHEN c.status = 'closed' THEN 'human' ELSE c.status END, last_message_role = 'visitor', last_message_preview = left(v.body, 140)
       FROM (SELECT body FROM chat_messages WHERE chat_id = $1 AND role = 'visitor' AND id > $2 ORDER BY id DESC LIMIT 1) v
      WHERE c.id = $1 AND (c.status = 'closed' OR c.last_message_role = 'agent')
        AND NOT EXISTS (SELECT 1 FROM chat_messages WHERE chat_id = $1 AND role = 'agent' AND id > $2)
      RETURNING c.*`, [id, message.id],
  )).rows[0] || updated;

  // Optional email copy — best-effort; the widget copy already succeeded.
  let emailed = false;
  if (chat.email) {
    try {
      const settings = (await db.query(`SELECT widget_name FROM settings WHERE id = 1`)).rows[0];
      const sent = await email.send({
        to: chat.email,
        subject: `Re: your chat with ${settings.widget_name}`,
        text: `${body}\n\n(You can also pick the chat back up right where you left it, on the page where you started it.)`,
        html: `<p style="white-space:pre-wrap">${escapeHtml(body)}</p><p style="color:#667">You can also pick the chat back up right where you left it, on the page where you started it.</p>`,
      });
      emailed = !sent?.skipped; // skipped: this address bounces or complained
    } catch (e) { console.error('reply email failed', e?.message); }
  }

  res.status(201).json({ message, chat: updated, emailed, email_failed: !!chat.email && !emailed });
}
