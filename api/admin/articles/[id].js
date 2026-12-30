// One knowledge base article: read, update, publish/unpublish, delete.

import { db } from 'hatchable';
import { foreign } from 'lib/guard.js';

export const access = 'admin';
export const methods = ['GET', 'PATCH', 'DELETE'];

export default async function (req, res) {
  if (foreign(req, res)) return;
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ error: 'Bad id.' });

  const existing = (await db.query(`SELECT * FROM kb_articles WHERE id = $1`, [id])).rows[0];
  if (!existing) return res.status(404).json({ error: 'Not found.' });

  if (req.method === 'GET') return res.json({ article: existing });
  if (req.method === 'DELETE') {
    await db.query(`DELETE FROM kb_articles WHERE id = $1`, [id]);
    return res.status(204).send('');
  }

  const b = req.body || {};
  const row = (await db.query(
    `UPDATE kb_articles SET
       title = $2, body = $3, published = $4, updated_at = now()
     WHERE id = $1 RETURNING *`,
    [
      id,
      b.title != null ? String(b.title).trim().slice(0, 200) : existing.title,
      b.body != null ? String(b.body).slice(0, 50000) : existing.body,
      b.published != null ? !!b.published : existing.published,
    ],
  )).rows[0];
  res.json({ article: row });
}
