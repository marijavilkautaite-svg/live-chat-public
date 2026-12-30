// Widget boot — the iframe's first call. Returns the widget identity (name,
// accent, greeting) and, when the visitor presents a chat key they're
// resuming, that chat's status + transcript so a returning visitor sees
// their history instead of a blank bubble.
//
// Public on purpose: the widget runs on other people's websites with no
// session. The only capability a visitor ever holds is their chat's
// unguessable public_key.

import { db } from 'hatchable';

export const access = 'public';
export const methods = ['GET'];

export default async function (req, res) {
  const settings = (await db.query(
    `SELECT widget_name, accent, greeting, offline_note FROM settings WHERE id = 1`,
  )).rows[0];

  // Capture the project origin once so handoff emails can deep-link the console.
  if (req.headers?.host) {
    await db.query(
      `UPDATE settings SET site_origin = $1 WHERE id = 1 AND site_origin IS NULL`,
      [`https://${req.headers.host}`],
    );
  }

  const out = { widget: settings, chat: null, messages: [] };

  const key = typeof req.query.chat === 'string' ? req.query.chat.slice(0, 64) : '';
  if (key) {
    const chat = (await db.query(
      `SELECT id, public_key, status, email FROM chats WHERE public_key = $1`, [key],
    )).rows[0];
    if (chat) {
      out.chat = { key: chat.public_key, status: chat.status, has_email: !!chat.email };
      out.messages = (await db.query(
        `SELECT id, role, author, body, client_ref, created_at FROM chat_messages
          WHERE chat_id = $1 ORDER BY id ASC LIMIT 200`,
        [chat.id],
      )).rows;
    }
  }

  res.json(out);
}
