// Small pure helpers shared across routes — tokens, escaping, and the plain-text
// ↔ HTML conversions every message goes through. No platform import; everything
// here is deterministic and safe to call from any handler.

// ─── escaping ───────────────────────────────────────────────────────────────
export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ─── tokens ─────────────────────────────────────────────────────────────────
// Unguessable public_ref for a conversation. Web Crypto works on both runtime
// tiers. We use it in the reply subject ([#ref]) so a customer's email reply
// threads straight back to the right conversation.
export function randomRef(nBytes = 9) {
  const a = new Uint8Array(nBytes);
  globalThis.crypto.getRandomValues(a);
  let s = '';
  for (let i = 0; i < a.length; i++) s += a[i].toString(16).padStart(2, '0');
  return s;
}

// ─── text → HTML ────────────────────────────────────────────────────────────
// A customer types plain text; an agent writes plain text in the composer. We
// store both a text body and a safe HTML rendering (escaped, newlines → <br>,
// blank lines → paragraph breaks, bare URLs linkified). Never trust the input.
export function textToHtml(text) {
  const safe = escapeHtml(String(text ?? '').trim());
  if (!safe) return '';
  return safe
    .split(/\n{2,}/)
    .map((para) => `<p>${linkify(para).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

// Linkify bare http(s) URLs in already-escaped text. We only ever run this on
// escaped output, so there's no injection surface.
function linkify(escaped) {
  return escaped.replace(
    /(https?:\/\/[^\s<]+[^\s<.,:;"')\]])/g,
    (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`,
  );
}

// ─── HTML → text ────────────────────────────────────────────────────────────
// When inbound email gives us HTML but no plain text, derive a readable text
// body (for previews and the text/plain copy on quoted replies). Crude on
// purpose — strip tags, decode the handful of entities that matter, collapse
// whitespace. Not a full HTML parser, and it doesn't need to be.
export function htmlToText(html) {
  return String(html ?? '')
    .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ─── preview ────────────────────────────────────────────────────────────────
// One-line preview for the inbox list. Always derive from text so a preview can
// never carry markup.
export function preview(text, max = 140) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

// ─── email parsing ──────────────────────────────────────────────────────────
// "Avery Quinn <avery@example.com>" → { name, email }. Tolerates a bare address.
export function parseAddress(raw) {
  const s = String(raw ?? '').trim();
  const m = s.match(/^\s*(?:"?([^"<]*)"?\s*)?<([^>]+)>\s*$/);
  if (m) return { name: (m[1] || '').trim(), email: m[2].trim().toLowerCase() };
  return { name: '', email: s.toLowerCase() };
}

export function isEmail(s) {
  return typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
}

export function firstName(name, fallback = 'there') {
  return String(name || '').trim().split(/\s+/)[0] || fallback;
}

// Title-case a handle for a default display name ("avery" → "Avery").
export function titleizeHandle(handle) {
  const h = String(handle || '').trim();
  if (!h) return '';
  return h.replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
