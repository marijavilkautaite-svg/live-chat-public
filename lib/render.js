// Server-side render helpers for Doorbell's public pages — the demo/landing
// page at / and the widget frame at /widget. Same html``/doc() idiom as the
// other templates (see skill `pages/server-render-a-page`); the widget frame
// ships its own minimal CSS instead of the tailwind doc, because it loads
// inside an iframe on someone else's site and every kilobyte shows.

import { db } from 'hatchable';

// ─── html`` — tagged-template HTML with auto-escaping ────────────────────────
// `${value}` is HTML-escaped UNLESS it is already-trusted HTML (a nested html``
// fragment, an array of them, or html.raw(s)). Never pass user input to .raw().
class Raw {
  constructor(s) { this.__raw = s; }
  toString() { return this.__raw; }
}
const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function rawify(v) {
  if (v == null || v === false) return '';
  if (v.__raw !== undefined) return v.__raw;
  if (Array.isArray(v)) return v.map(rawify).join('');
  return esc(v);
}
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += rawify(values[i]) + strings[i + 1];
  return new Raw(out);
}
html.raw = (s) => new Raw(String(s ?? ''));

// ─── doc() — the full HTML document ──────────────────────────────────────────
// The accent is injected server-side as a CSS variable, so the brand color is
// correct on the very first paint. Alpine loads for the submit interaction.
export function doc({ title = 'Contact', description = '', accent = '#5b8def', url = '', noindex = false }, body) {
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accent || '') ? accent : '#5b8def';
  return `<!DOCTYPE html><html lang="en" data-theme="light"><head>`
    + `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
    + `<title>${esc(title)}</title>`
    + `<meta name="color-scheme" content="light dark">`
    + `<meta name="theme-color" content="${esc(safeAccent)}">`
    + (noindex ? `<meta name="robots" content="noindex">` : '')
    + (description ? `<meta name="description" content="${esc(description)}">` : '')
    + `<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}">`
    + (url ? `<meta property="og:url" content="${esc(url)}">` : '')
    + (description ? `<meta property="og:description" content="${esc(description)}">` : '')
    + `<meta name="twitter:card" content="summary">`
    + `<link rel="preconnect" href="https://rsms.me/">`
    + `<link rel="stylesheet" href="https://rsms.me/inter/inter.css">`
    + `<link rel="stylesheet" href="/theme.css">`
    + `<script src="https://cdn.tailwindcss.com"></script>`
    + `<script src="https://unpkg.com/alpinejs@3.x.x/dist/cdn.min.js" defer></script>`
    + `<style>:root{--brand:${safeAccent};--brand-ink:${safeAccent};--brand-soft:${safeAccent}1f}</style>`
    + `</head><body class="min-h-screen antialiased bg-[var(--bg)] text-[var(--text)]">${body}</body></html>`;
}

// ─── icon() — inline SVG (a small subset of the console's set) ────────────────
const ICONS = {
  inbox:        'M22 12h-6l-2 3h-4l-2-3H2 M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  mail:         'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M22 6l-10 7L2 6',
  check:        'M20 6L9 17l-5-5',
  'check-circle':'M22 11.08V12a10 10 0 1 1-5.93-9.14 M22 4L12 14.01l-3-3',
  send:         'M22 2L11 13 M22 2l-7 20-4-9-9-4 20-7z',
  clock:        'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2',
};
export function icon(name, size = 16, cls = '') {
  const d = ICONS[name];
  if (!d) return '';
  const paths = d.split(' M').map((seg, i) => `<path d="${(i === 0 ? '' : 'M') + seg}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24"`
    + ` fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"`
    + ` class="${esc(cls)}" aria-hidden="true">${paths}</svg>`;
}

// ─── settings loader for the public page ─────────────────────────────────────
export async function loadPublicSettings() {
  const r = await db.query(
    `SELECT widget_name, accent, greeting, offline_note FROM settings WHERE id = 1`,
  );
  return r.rows[0] || { widget_name: 'Support', accent: '#5b8def', greeting: 'Hi! Ask us anything.', offline_note: '' };
}

export function absUrl(req, path) {
  const host = req.headers?.host;
  return host ? `https://${host}${path}` : path;
}
