// The console's chat list. ?folder=human|open|closed|all (default human —
// the team's queue is the first thing an agent should see), ?q= searches
// label, email, and last message.

import { db } from 'hatchable';

export const access = 'admin';
export const methods = ['GET'];

export default async function (req, res) {
  const folder = ['human', 'open', 'closed', 'all'].includes(req.query.folder) ? req.query.folder : 'human';

  const max = Math.min(2000, Math.max(200, parseInt(req.query.max, 10) || 200));

  const where = [];
  const params = [];
  if (folder !== 'all') { params.push(folder); where.push(`status = $${params.length}`); }
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    params.push(`%${req.query.q.trim()}%`);
    const i = params.length;
    where.push(`(visitor_label ILIKE $${i} OR email ILIKE $${i} OR last_message_preview ILIKE $${i})`);
  }

  const rows = (await db.query(
    `SELECT id, public_key, status, visitor_label, email, page_url,
            last_message_at, last_message_preview, last_message_role, created_at
       FROM chats
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY last_message_at DESC
       LIMIT ${max}`,
    params,
  )).rows;

  res.json({ chats: rows, folder });
}
