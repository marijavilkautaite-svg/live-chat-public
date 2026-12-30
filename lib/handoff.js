// Telling the team that a visitor waits for a person.
import { db, email } from 'hatchable';
import { escapeHtml, preview } from 'lib/util.js';
import { take } from 'lib/limits.js';

// The inbox shows why the last mail failed: nobody reads a log.
async function mailTeam(settings, message) {
  try {
    const sent = await email.send({ to: settings.notify_address, ...message });
    if (sent?.skipped) throw new Error('This address bounces mail or has reported it as spam.');
  } catch (e) {
    console.error('mail to the team failed', e?.message);
    await db.query(`UPDATE settings SET notify_error = $1 WHERE id = 1`, [String(e?.message || e).replace(/^gateway\s+\S+\s+\d{3}:\s*/i, '').slice(0, 300)]);
    throw e;
  }
  // The mail is out: nothing after this may make it look unsent.
  await db.query(`UPDATE settings SET notify_error = NULL WHERE id = 1 AND notify_error IS NOT NULL`).catch(() => {});
}

// At most one mail per chat in an hour, unless the team answered in between, and
// a ceiling in all (lib/limits.js). What is held back or fails goes into the
// hourly summary.
export async function notifyTeam(settings, chat, who) {
  if (!settings.notify_address) return false;
  const { rows } = await db.query(
    `UPDATE chats c SET notified_at = now()
      WHERE c.id = $1
        AND (c.notified_at IS NULL OR c.notified_at < now() - interval '1 hour'
             OR EXISTS (SELECT 1 FROM chat_messages m WHERE m.chat_id = c.id AND m.role = 'agent' AND m.created_at > c.notified_at))
      RETURNING (SELECT max(m.id) FROM chat_messages m WHERE m.chat_id = c.id AND m.role = 'agent') AS answer`, [chat.id]);
  if (!rows.length) return false;
  try {
    // A visitor's own ceiling is for chats nobody answered yet. In a talk with the
    // team each answer allows one more mail, and only the ceiling in all counts.
    if (!(await take('mail', rows[0].answer ? `answer ${rows[0].answer}` : who))) throw new Error('held back for the summary');
    const transcript = (await db.query(
      `SELECT role, body FROM chat_messages WHERE chat_id = $1 ORDER BY id DESC LIMIT 20`, [chat.id],
    )).rows.reverse().map((m) => `${m.role === 'visitor' ? chat.visitor_label : m.role.toUpperCase()}: ${m.body}`).join('\n\n');
    const consoleUrl = settings.site_origin ? `${settings.site_origin}/admin#/c/${chat.id}` : '';
    await mailTeam(settings, {
      subject: `[${settings.widget_name}] ${chat.visitor_label} needs a human`,
      text: `${transcript}\n\n${chat.email ? `Visitor email: ${chat.email}\n` : ''}${consoleUrl ? `Reply from the console: ${consoleUrl}` : ''}`,
      html: `<p><strong>${escapeHtml(chat.visitor_label)}</strong> needs a human in the ${escapeHtml(settings.widget_name)} chat.</p><pre style="white-space:pre-wrap;font:14px/1.5 -apple-system,sans-serif">${escapeHtml(transcript)}</pre>${chat.email ? `<p>Visitor email: <a href="mailto:${escapeHtml(chat.email)}">${escapeHtml(chat.email)}</a></p>` : ''}${consoleUrl ? `<p><a href="${escapeHtml(consoleUrl)}">Reply from the console</a></p>` : ''}`,
    });
    return true;
  } catch {
    // not told after all
    await db.query(`UPDATE chats SET notified_at = $2::timestamptz WHERE id = $1`, [chat.id, chat.notified_at || null]);
    return false;
  }
}

// Once an hour: one mail about everyone who still waits and whom no mail named.
export async function remindTeam(settings) {
  if (!settings.notify_address) return 0;
  // Marked first, so two runs at once can't both send it; taken back if it fails.
  const { rows } = await db.query(
    `UPDATE chats SET notified_at = now()
      WHERE status = 'human' AND last_message_role <> 'agent' AND (notified_at IS NULL OR notified_at < last_message_at)
      RETURNING id, visitor_label, last_message_preview, last_message_at`);
  if (!rows.length) return 0;
  rows.sort((a, b) => a.id - b.id);
  const consoleUrl = settings.site_origin ? `${settings.site_origin}/admin#/inbox/human` : '';
  const lines = rows.slice(0, 20).map((c) => `${c.visitor_label}: ${preview(c.last_message_preview, 100)}`);
  const text = `${lines.join('\n')}${rows.length > 20 ? `\nand ${rows.length - 20} more` : ''}`;
  try {
    await mailTeam(settings, {
      subject: `[${settings.widget_name}] ${rows.length === 1 ? '1 visitor is' : `${rows.length} visitors are`} waiting for a human`,
      text: `${text}${consoleUrl ? `\n\nOpen the chats: ${consoleUrl}` : ''}`,
      html: `<pre style="white-space:pre-wrap;font:14px/1.5 -apple-system,sans-serif">${escapeHtml(text)}</pre>${consoleUrl ? `<p><a href="${escapeHtml(consoleUrl)}">Open the chats</a></p>` : ''}`,
    });
  } catch (e) {
    await db.query(`UPDATE chats SET notified_at = NULL WHERE id = ANY($1::bigint[])`, [rows.map((c) => c.id)]);
    throw e;
  }
  return rows.length;
}
