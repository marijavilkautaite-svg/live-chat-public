// Caller identity for the console — same collaborator model as Team App:
// console routes are `access: 'admin'`, WHO is acting comes from the
// x-hatchable-caller header. No custom signup; share the project to add a
// teammate.

import { titleizeHandle } from 'lib/util.js';

export function caller(req) {
  let c = {};
  try { c = JSON.parse(req.headers['x-hatchable-caller'] || '{}'); } catch {}
  const handle = c.handle || c.id || 'agent';
  return {
    id: c.id || null,
    handle,
    name: c.name || c.display_name || titleizeHandle(handle) || 'Agent',
  };
}

// Other apps on hatchable.site count as the same site to a browser, so the
// sign-in alone does not prove that a write came from this console. A browser
// always names the page's origin on such a write; a call without one (the
// owner's AI, a script) is not a stranger's page using the sign-in. Every admin
// route that writes starts with: if (foreign(req, res)) return;
export function foreign(req, res) {
  const origin = req.headers.origin;
  if (req.method === 'GET' || origin === undefined) return false;
  try { if (new URL(origin).host === req.headers.host) return false; } catch {}
  res.status(403).json({ error: 'This request did not come from the app itself.', code: 'origin' });
  return true;
}

export const CHAT_STATUSES = ['open', 'human', 'closed'];
