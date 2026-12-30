// Hourly tidy: a chat nobody has touched for a day is over. One that still
// waits for the team stays in their queue until somebody answers or closes it,
// and the team gets one mail about waiting chats no mail has named yet.

import { db } from 'hatchable';
import { remindTeam } from 'lib/handoff.js';

export const access = 'scheduler';
export const methods = ['POST'];

export default async function (req, res) {
  // A visitor whose answer never came, because the server stopped halfway.
  await db.query(
    `UPDATE chats SET status = 'human' WHERE status = 'open' AND last_message_role = 'visitor' AND last_message_at < now() - interval '10 minutes'`,
  );
  await db.query(`DELETE FROM widget_usage WHERE created_at < now() - interval '2 days'`);
  const closed = await db.query(
    `UPDATE chats SET status = 'closed'
      WHERE (status = 'open' OR (status = 'human' AND last_message_role = 'agent')) AND last_message_at < now() - interval '24 hours'`,
  );
  let reminded = 0;
  try {
    reminded = await remindTeam((await db.query(`SELECT * FROM settings WHERE id = 1`)).rows[0]);
  } catch (e) { /* shown in the inbox; next try in an hour */ }
  res.json({ closed: closed.rowCount ?? closed.changes ?? 0, reminded });
}
