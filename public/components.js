// Reusable UI for the Frontdesk console — the inbox shares these primitives.
// React + htm via UMD globals (window.React / window.ReactDOM / window.htm), no
// JSX, no build step, no esm.sh, so it passes the native engine's link-check on
// a fork. Every visual choice reads a token from /theme.css. components.js loads
// before admin.js and populates window.UI.

const React = window.React;
const { useState, useEffect } = React;
const htm = window.htm;
const html = htm.bind(React.createElement);

// ─── Button ─────────────────────────────────────────────────────────────────
function Button({ variant = 'primary', size = 'md', loading = false, children, ...rest }) {
  const base = 'relative inline-flex items-center justify-center font-medium rounded-[var(--radius)] transition-all focus-visible:outline-none disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap';
  const sizes = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-6 text-base gap-2' };
  const variants = {
    primary:     'bg-[var(--brand)] text-[var(--brand-fg)] hover:brightness-110 active:brightness-95 shadow-[var(--shadow-card)]',
    secondary:   'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] hover:bg-[var(--surface-2)]',
    outline:     'bg-transparent text-[var(--text)] border border-[var(--border)] hover:bg-[var(--surface-2)]',
    ghost:       'text-[var(--text-dim)] hover:bg-[var(--bg-tint)] hover:text-[var(--text)]',
    destructive: 'bg-[var(--danger)] text-[var(--danger-fg)] hover:brightness-110',
  };
  return html`<button disabled=${loading || rest.disabled} class=${`${base} ${sizes[size]} ${variants[variant]}`} ...${rest}>
    ${loading && html`<${Spinner} size=${size === 'lg' ? 18 : 14} class="absolute" />`}
    <span class=${loading ? 'opacity-0 inline-flex items-center gap-2' : 'inline-flex items-center gap-2'}>${children}</span>
  </button>`;
}

// ─── Form controls ──────────────────────────────────────────────────────────
function Input({ invalid = false, class: extra = '', ...rest }) {
  const border = invalid ? 'border-[var(--danger)]' : 'border-[var(--border)]';
  return html`<input class=${`h-10 w-full rounded-[var(--radius)] border bg-[var(--surface)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] transition-colors focus-visible:outline-none focus-visible:border-[var(--brand)] disabled:opacity-50 ${border} ${extra}`} ...${rest} />`;
}
function Textarea({ invalid = false, rows = 4, class: extra = '', ...rest }) {
  const border = invalid ? 'border-[var(--danger)]' : 'border-[var(--border)]';
  return html`<textarea rows=${rows} class=${`w-full rounded-[var(--radius)] border bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] transition-colors focus-visible:outline-none focus-visible:border-[var(--brand)] disabled:opacity-50 resize-none leading-relaxed ${border} ${extra}`} ...${rest}></textarea>`;
}
function Select({ class: extra = '', children, ...rest }) {
  return html`<select class=${`h-10 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] transition-colors focus-visible:outline-none focus-visible:border-[var(--brand)] ${extra}`} ...${rest}>${children}</select>`;
}
function Field({ label, hint, children, error }) {
  return html`<label class="block">
    ${label && html`<span class="block text-sm font-medium text-[var(--text)] mb-1.5">${label}</span>`}
    ${hint && html`<span class="block text-xs text-[var(--text-faint)] mb-2 leading-relaxed">${hint}</span>`}
    ${children}
    ${error && html`<span class="block text-xs text-[var(--danger)] mt-1.5">${error}</span>`}
  </label>`;
}

// ─── Card / Badge / Spinner ──────────────────────────────────────────────────
function Card({ children, class: extra = '', ...rest }) {
  return html`<div class=${`rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] ${extra}`} ...${rest}>${children}</div>`;
}
function Badge({ variant = 'default', children }) {
  const variants = {
    default: 'bg-[var(--bg-tint)] text-[var(--text-dim)] border-[var(--border)]',
    success: 'bg-[var(--success-bg)] text-[var(--success)] border-transparent',
    warning: 'bg-[var(--warning-bg)] text-[var(--warning)] border-transparent',
    info:    'bg-[var(--info-bg)] text-[var(--info)] border-transparent',
    error:   'bg-[var(--danger-bg)] text-[var(--danger)] border-transparent',
    brand:   'bg-[var(--brand-soft)] text-[var(--brand)] border-transparent',
    note:    'bg-[var(--note-bg)] text-[var(--note)] border-transparent',
  };
  return html`<span class=${`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${variants[variant] || variants.default}`}>${children}</span>`;
}
function Spinner({ size = 16, class: extra = '' }) {
  return html`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" class=${`spin ${extra}`} aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.5" opacity="0.2" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
  </svg>`;
}

// Avatar — a colored initial chip; the color is derived from the handle so the
// same agent is always the same color.
function Avatar({ name, size = 28, class: extra = '' }) {
  const label = String(name || '?').trim();
  let h = 0;
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  const style = { width: `${size}px`, height: `${size}px`, background: `hsl(${hue} 55% 50% / 0.18)`, color: `hsl(${hue} 60% 55%)` };
  return html`<span class=${`rounded-full inline-flex items-center justify-center font-semibold flex-shrink-0 ${extra}`} style=${style} title=${label}>
    <span style=${{ fontSize: `${Math.round(size * 0.42)}px` }}>${label.slice(0, 1).toUpperCase()}</span>
  </span>`;
}

// ─── Dialog / Drawer ─────────────────────────────────────────────────────────
function Dialog({ open, onClose, children, maxWidth = '30rem' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return html`
    <div class="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[10vh]" role="dialog" aria-modal="true">
      <div class="fixed inset-0 bg-[var(--scrim)] backdrop-blur-sm" onClick=${onClose}></div>
      <div class="relative w-full rounded-[var(--radius-lg)] bg-[var(--surface)] shadow-[var(--shadow-pop)] overflow-hidden fade-up" style=${{ maxWidth }}>${children}</div>
    </div>`;
}
function Drawer({ open, onClose, title, children, footer, width = '34rem' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return html`
    <div class="fixed inset-0 z-50" role="dialog" aria-modal="true">
      <div class="absolute inset-0 bg-[var(--scrim)] backdrop-blur-sm" onClick=${onClose}></div>
      <div class="absolute right-0 top-0 h-full bg-[var(--surface)] border-l border-[var(--border)] shadow-[var(--shadow-pop)] flex flex-col w-full" style=${{ maxWidth: width }}>
        <div class="flex items-center justify-between px-5 h-14 border-b border-[var(--border-soft)] flex-shrink-0">
          <h2 class="text-base font-semibold">${title}</h2>
          <button onClick=${onClose} class="h-8 w-8 inline-flex items-center justify-center rounded-[var(--radius)] text-[var(--text-dim)] hover:bg-[var(--bg-tint)]"><${Icon} name="x" size=${16} /></button>
        </div>
        <div class="flex-1 overflow-y-auto px-5 py-5">${children}</div>
        ${footer && html`<div class="flex items-center justify-end gap-2 px-5 h-16 border-t border-[var(--border-soft)] flex-shrink-0">${footer}</div>`}
      </div>
    </div>`;
}

// ─── Toasts ──────────────────────────────────────────────────────────────────
const toasts = (() => {
  const listeners = new Set();
  let id = 0;
  return {
    push(msg, opts = {}) {
      const t = { id: ++id, msg, variant: opts.variant || 'default', duration: opts.duration ?? 2800 };
      listeners.forEach((l) => l({ type: 'push', toast: t }));
      if (t.duration) setTimeout(() => this.dismiss(t.id), t.duration);
    },
    dismiss(tid) { listeners.forEach((l) => l({ type: 'dismiss', id: tid })); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})();
function ToastContainer() {
  const [items, setItems] = useState([]);
  useEffect(() => toasts.subscribe((e) => {
    if (e.type === 'push') setItems((s) => [...s, e.toast]);
    if (e.type === 'dismiss') setItems((s) => s.filter((t) => t.id !== e.id));
  }), []);
  const variants = {
    default: 'bg-[var(--surface)] border-[var(--border)] text-[var(--text)]',
    success: 'bg-[var(--success-bg)] border-[var(--success)] text-[var(--success)]',
    error:   'bg-[var(--danger-bg)] border-[var(--danger)] text-[var(--danger)]',
  };
  return html`<div class="fixed bottom-4 right-4 z-[70] flex flex-col gap-2">
    ${items.map((t) => html`<div key=${t.id} class=${`rounded-[var(--radius)] border px-4 py-3 text-sm shadow-[var(--shadow-pop)] min-w-[240px] fade-up ${variants[t.variant] || variants.default}`} role="status">${t.msg}</div>`)}
  </div>`;
}

// ─── Icons ────────────────────────────────────────────────────────────────────
const ICONS = {
  inbox:           'M22 12h-6l-2 3h-4l-2-3H2 M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  mail:            'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M22 6l-10 7L2 6',
  'message':       'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  send:            'M22 2L11 13 M22 2l-7 20-4-9-9-4 20-7z',
  'sticky-note':   'M21 15l-6 6H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10z M15 21v-5a1 1 0 0 1 1-1h5',
  user:            'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  users:           'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  clock:           'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2',
  'check':         'M20 6L9 17l-5-5',
  'check-circle':  'M22 11.08V12a10 10 0 1 1-5.93-9.14 M22 4L12 14.01l-3-3',
  x:               'M18 6L6 18 M6 6l12 12',
  plus:            'M12 5v14 M5 12h14',
  search:          'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35',
  tag:             'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z M7 7h.01',
  archive:         'M21 8v13H3V8 M1 3h22v5H1z M10 12h4',
  'corner-up-left':'M9 14L4 9l5-5 M4 9h11a4 4 0 0 1 4 4v7',
  'chevron-left':  'M15 18l-6-6 6-6',
  'chevron-right': 'M9 18l6-6-6-6',
  'chevron-down':  'M6 9l6 6 6-6',
  'arrow-left':    'M19 12H5 M12 19l-7-7 7-7',
  'external-link': 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6 M15 3h6v6 M10 14L21 3',
  trash:           'M3 6h18 M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2 M10 11v6 M14 11v6',
  settings:        'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  'alert-circle':  'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 8v4 M12 16h.01',
  'clock-snooze':  'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2',
  zap:             'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  'pen':           'M12 20h9 M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z',
  copy:            'M20 9H11a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2z M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  layers:          'M12 2L2 7l10 5 10-5-10-5z M2 17l10 5 10-5 M2 12l10 5 10-5',
  flag:            'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z M4 22v-7',
};
function Icon({ name, size = 16, class: extraClass = '', ...rest }) {
  const d = ICONS[name];
  if (!d) return null;
  return html`<svg xmlns="http://www.w3.org/2000/svg" width=${size} height=${size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"
    class=${extraClass} aria-hidden="true" ...${rest}>${d.split(' M').map((seg, i) => html`<path key=${i} d=${(i === 0 ? '' : 'M') + seg} />`)}</svg>`;
}

window.UI = {
  html,
  Button, Input, Textarea, Select, Field,
  Card, Dialog, Drawer,
  Badge, Spinner, Icon, Avatar,
  toasts, ToastContainer,
};
