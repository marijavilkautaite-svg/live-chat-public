// Console counts + the honesty metrics: how many chats the AI actually
// resolved (closed without a human), and how many are waiting on the team
// right now. One round-trip on load and after mutations.

import { db } from 'hatchable';

export const access = 'admin';
export const methods = ['GET'];

export default async function (req, res) {
  const counts = (await db.query(
    `SELECT
       count(*) FILTER (WHERE status = 'human')  AS human,
       count(*) FILTER (WHERE status = 'open')   AS open,
       count(*) FILTER (WHERE status = 'closed') AS closed,
       count(*)                                  AS all
     FROM chats`,
  )).rows[0];

  const stats = (await db.query(
    `SELECT
       count(*) FILTER (WHERE created_at >= date_trunc('day', now()))                    AS new_today,
       count(*) FILTER (WHERE status = 'closed' AND notified_at IS NULL AND EXISTS
         (SELECT 1 FROM chat_messages m WHERE m.chat_id = chats.id AND m.role = 'ai'))   AS ai_resolved,
       count(*) FILTER (WHERE status = 'human')                                          AS waiting
     FROM chats`,
  )).rows[0];

  const { c: articles } = (await db.query(`SELECT count(*) c FROM kb_articles WHERE published`)).rows[0];

  const intify = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number(v)]));
  res.json({ counts: intify(counts), stats: { ...intify(stats), articles: Number(articles) } });
}
