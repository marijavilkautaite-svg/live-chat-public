// Ceilings for what strangers can set off. Per visitor first, so one computer
// can't use up everybody's share; the totals only stop a flood from many.
import { db } from 'hatchable';

const LIMITS = {
  //        per visitor: hour, day     in all: hour, day
  post: [200, 600, 1e6, 1e7], // every send from the widget
  chat: [20, 60, 1000, 10000], // new chats
  ai:   [40, 150, 200, 1500], // AI answers; above it a person gets the chat
  mail: [3, 10, 20, 60], // single mails to the team; the rest is in the hourly summary
};

// One IPv6 home has many addresses: its first four groups name it, and a "::"
// in there has to be written out first.
function network(raw) {
  const v4 = raw.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4 || !raw.includes(':')) return v4 ? v4[1] : raw;
  const [head, tail] = raw.toLowerCase().split('::').map((s) => s.split(':').filter(Boolean));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

export async function visitorId(req) {
  // The platform writes the real address into x-real-ip and at the END of
  // x-forwarded-for. What stands before it there is whatever the visitor sent.
  const raw = String(req.headers?.['x-real-ip'] || String(req.headers?.['x-forwarded-for'] || '').split(',').at(-1)).trim();
  const ip = network(raw);
  return (await db.query(`SELECT encode(sha256(convert_to($1 || coalesce(visitor_salt, ''), 'UTF8')), 'hex') AS who FROM settings WHERE id = 1`, [ip])).rows[0].who;
}

// Counts one use, before it happens. False: the ceiling is reached. Written down
// first and counted after, up to its own row: requests at the same moment see
// each other, and the ones that come too late don't shut out the ones in time.
export async function take(kind, who = '') {
  const { rows: [{ id }] } = await db.query('INSERT INTO widget_usage (kind, who) VALUES ($1, $2) RETURNING id', [kind, who]);
  const { rows: [{ ok }] } = await db.query(
    `SELECT count(*) FILTER (WHERE who = $2 AND created_at > now() - interval '1 hour') <= $3
        AND count(*) FILTER (WHERE who = $2) <= $4
        AND count(*) FILTER (WHERE created_at > now() - interval '1 hour') <= $5
        AND count(*) <= $6 AS ok
       FROM widget_usage WHERE kind = $1 AND id <= $7 AND created_at > now() - interval '1 day'`, [kind, who, ...LIMITS[kind], id]);
  if (!ok) await db.query('DELETE FROM widget_usage WHERE id = $1', [id]);
  return ok;
}
