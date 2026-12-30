// Knowledge base list + create. The articles are the AI's entire worldview,
// so the console makes editing them the second tab, not a buried setting.

import { db } from 'hatchable';
import { foreign } from 'lib/guard.js';

export const access = 'admin';
export const methods = ['GET', 'POST'];

export default async function (req, res) {
  if (foreign(req, res)) return;
  if (req.method === 'GET') {
    const rows = (await db.query(
      `SELECT id, title, left(body, 240) AS excerpt, published, updated_at FROM kb_articles
       ORDER BY updated_at DESC LIMIT 200`,
    )).rows;
    return res.json({ articles: rows });
  }

  const b = req.body || {};
  const title = String(b.title || '').trim().slice(0, 200);
  const body = String(b.body || '').slice(0, 50000);
  if (!title) return res.status(400).json({ error: 'Title required.' });

  const row = (await db.query(
    `INSERT INTO kb_articles (title, body, published) VALUES ($1, $2, $3) RETURNING *`,
    [title, body, b.published !== false],
  )).rows[0];
  res.status(201).json({ article: row });
}
