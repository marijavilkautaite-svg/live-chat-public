// Widget settings — GET the row, PUT the changes. `accent` themes the bubble
// and panel on the customer's site at runtime; no redeploy to rebrand.

import { db } from 'hatchable';
import { foreign } from 'lib/guard.js';

export const access = 'admin';
export const methods = ['GET', 'PUT'];

export default async function (req, res) {
  if (foreign(req, res)) return;
  if (req.method === 'GET') {
    const s = (await db.query(`SELECT * FROM settings WHERE id = 1`)).rows[0];
    delete s.visitor_salt;
    return res.json({ settings: s });
  }

  const b = req.body || {};
  const e = (await db.query(`SELECT * FROM settings WHERE id = 1`)).rows[0];

  let accent = e.accent;
  if (b.accent != null) {
    const a = String(b.accent).trim();
    accent = /^#[0-9a-fA-F]{6}$/.test(a) ? a : e.accent;
  }

  const row = (await db.query(
    `UPDATE settings SET
       widget_name = $1, accent = $2, greeting = $3, ai_enabled = $4,
       notify_error = CASE WHEN notify_address IS DISTINCT FROM $5 THEN NULL ELSE notify_error END,
       notify_address = $5, offline_note = $6, updated_at = now()
     WHERE id = 1 RETURNING *`,
    [
      b.widget_name != null ? String(b.widget_name).slice(0, 120) : e.widget_name,
      accent,
      b.greeting != null ? String(b.greeting).slice(0, 500) : e.greeting,
      b.ai_enabled != null ? !!b.ai_enabled : e.ai_enabled,
      b.notify_address != null ? (String(b.notify_address).trim().slice(0, 200) || null) : e.notify_address,
      b.offline_note != null ? String(b.offline_note).slice(0, 300) : e.offline_note,
    ],
  )).rows[0];
  delete row.visitor_salt;
  res.json({ settings: row });
}
