// One chat. GET the transcript (with AI citation meta); PATCH the status
// (close it, reopen it, pull it back to the AI lane); DELETE removes it.

import { db } from 'hatchable';
import { CHAT_STATUSES, foreign } from 'lib/guard.js';

export const access = 'admin';
export const methods = ['GET', 'PATCH', 'DELETE'];

export default async function (req, res) {
  if (foreign(req, res)) return;
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ error: 'Bad id.' });

  const chat = (await db.query(`SELECT * FROM chats WHERE id = $1`, [id])).rows[0];
  if (!chat) return res.status(404).json({ error: 'Not found.' });

  if (req.method === 'DELETE') {
    await db.query(`DELETE FROM chats WHERE id = $1`, [id]);
    return res.status(204).send('');
  }

  if (req.method === 'PATCH') {
    const status = req.body && req.body.status;
    if (!CHAT_STATUSES.includes(status)) return res.status(400).json({ error: 'Bad status.' });
    const updated = (await db.query(
      `UPDATE chats SET status = $2 WHERE id = $1 RETURNING *`, [id, status],
    )).rows[0];
    return res.json({ chat: updated });
  }

  const messages = (await db.query(
    `SELECT id, role, author, body, meta, created_at FROM chat_messages
      WHERE chat_id = $1 ORDER BY id ASC LIMIT 500`,
    [id],
  )).rows;
  res.json({ chat, messages });
}
