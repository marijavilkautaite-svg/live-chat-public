// Doorbell console — three tabs: Chats (the queue, humans-needed first),
// Knowledge (the articles the AI answers from), Settings. Same React + htm
// via UMD globals pattern as the other templates; every /api/admin/* call is
// admin-gated, a 401 bounces to the Hatchable console login.

const React = window.React;
const { useState, useEffect, useCallback, useRef } = React;
const { createRoot } = window.ReactDOM;
const {
  html, Button, Input, Textarea, Field,
  Drawer, Badge, Spinner, Icon, Avatar, toasts, ToastContainer,
} = window.UI;

// Signed out: to the sign-in, but only once. Whoever comes back from there and is still
// not let in (a visitor of a private copy, say) gets a page that stands still.
const CAME = 'live-chat:from-sign-in';
const mark = (v) => { try { if (v === undefined) return sessionStorage.getItem(CAME); if (v) sessionStorage.setItem(CAME, v); else sessionStorage.removeItem(CAME); } catch { /* no storage: the address still tells */ } return null; };
const here = () => { const u = new URL(location.href); u.searchParams.delete('_hbgate'); return u.href; };
const cameBack = () => new URL(location.href).searchParams.has('_hbgate') || !!mark();
let leaving = false;
function signIn() {
  if (leaving) return;
  leaving = true;
  const url = 'https://hatchable.com/console/login?redirect=' + encodeURIComponent(here());
  if (!cameBack()) { mark('1'); window.location.href = url; return; }
  document.body.innerHTML = '<main style="max-width:520px;margin:0 auto;padding:20vh 24px 40px;font-family:var(--sans)"><h1 style="font-size:24px;line-height:1.25;font-weight:600">This page is for the team behind this chat</h1><p style="margin:12px 0 24px;color:var(--text-dim)">Sign in with your Hatchable account.</p><a style="display:inline-flex;align-items:center;min-height:48px;padding:0 24px;border-radius:var(--radius);background:var(--text);color:var(--bg);font-weight:600;text-decoration:none">Sign in</a></main>';
  // gate=1: without it the sign-in page sends a visitor of a private copy straight back.
  document.querySelector('main a').href = url + '&gate=1';
}
// A call that works: a sign-in that runs out later leads to the sign-in page again.
function letIn() {
  if (!cameBack()) return;
  mark('');
  history.replaceState(history.state, '', here());
}
async function adminFetch(path, init = {}) {
  const r = await fetch(path, { ...init, redirect: 'manual' });
  if (r.type === 'opaqueredirect' || r.status === 401 || r.status === 0) {
    signIn();
    return null;
  }
  if (r.status === 403) {
    document.body.innerHTML = '<div style="padding:4rem;text-align:center;font-family:system-ui;color:#9b9ba3">This console is private. Ask the owner to add you as a collaborator.</div>';
    return null;
  }
  if (r.ok) letIn();
  return r;
}
async function adminJSON(path, init) {
  const r = await adminFetch(path, init);
  if (!r) return null;
  if (r.status === 204) return {};
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Request failed.');
  return d;
}

function ago(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'now';
  const m = s / 60; if (m < 60) return `${Math.floor(m)}m`;
  const h = m / 60; if (h < 24) return `${Math.floor(h)}h`;
  return `${Math.floor(h / 24)}d`;
}
function applyAccent(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return;
  const root = document.documentElement;
  root.style.setProperty('--brand', hex);
  root.style.setProperty('--brand-ink', hex);
  root.style.setProperty('--brand-soft', `${hex}1f`);
}

const FOLDERS = [
  { id: 'human',  label: 'Needs a human', icon: 'user' },
  { id: 'open',   label: 'With the AI',   icon: 'zap' },
  { id: 'closed', label: 'Closed',        icon: 'check-circle' },
  { id: 'all',    label: 'All',           icon: 'layers' },
];
const STATUS_BADGE = {
  open:   { label: 'AI',     variant: 'brand' },
  human:  { label: 'Human',  variant: 'warning' },
  closed: { label: 'Closed', variant: 'success' },
};

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/').filter(Boolean);
  if (parts[0] === 'c' && parts[1]) return { view: 'chat', id: Number(parts[1]) };
  if (parts[0] === 'kb') return { view: 'kb' };
  if (parts[0] === 'settings') return { view: 'settings' };
  const folder = FOLDERS.some((f) => f.id === parts[1]) ? parts[1] : 'human';
  return { view: 'inbox', folder };
}

function App() {
  const [route, setRoute] = useState(parseHash());
  const [counts, setCounts] = useState({});
  const [stats, setStats] = useState({});
  const [settings, setSettings] = useState({ widget_name: 'Support', accent: '#5b8def' });

  const refresh = useCallback(() => {
    adminJSON('/api/admin/overview').then((d) => { if (d) { setCounts(d.counts); setStats(d.stats); } }).catch(() => {});
  }, []);

  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    adminJSON('/api/admin/settings').then((d) => { if (d) { setSettings(d.settings); applyAccent(d.settings.accent); } }).catch(() => {});
    refresh();
  }, []);

  return html`
    <div class="h-screen flex flex-col">
      <header class="border-b border-[var(--border-soft)] bg-[var(--surface)] flex-shrink-0">
        <div class="h-14 px-4 sm:px-5 flex items-center justify-between gap-4">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="h-7 w-7 rounded-[var(--radius-sm)] bg-[var(--brand)] text-[var(--brand-fg)] inline-flex items-center justify-center"><${Icon} name="message" size=${15} /></span>
            <span class="font-semibold text-sm truncate">${settings.widget_name} · Live Chat</span>
          </div>
          <nav class="flex items-center gap-1">
            ${[
              { id: 'inbox', label: 'Chats', icon: 'inbox', active: route.view === 'inbox' || route.view === 'chat', href: '#/inbox/human' },
              { id: 'kb', label: 'Knowledge', icon: 'copy', active: route.view === 'kb', href: '#/kb' },
              { id: 'settings', label: 'Settings', icon: 'settings', active: route.view === 'settings', href: '#/settings' },
            ].map((l) => html`<a key=${l.id} href=${l.href}
              class=${`inline-flex items-center gap-2 px-3 h-9 rounded-[var(--radius)] text-sm transition-colors ${l.active ? 'bg-[var(--bg-tint)] text-[var(--text)]' : 'text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-[var(--bg-tint)]'}`}>
              <${Icon} name=${l.icon} size=${15} /> <span class="hidden sm:inline">${l.label}</span></a>`)}
          </nav>
          <a href="/" target="_blank" rel="noopener" class="hidden sm:inline-flex text-xs text-[var(--text-dim)] hover:text-[var(--text)] items-center gap-1.5 px-2.5 h-8 rounded-[var(--radius)] hover:bg-[var(--bg-tint)]">Demo page <${Icon} name="external-link" size=${13} /></a>
        </div>
      </header>
      <div class="flex-1 flex min-h-0">
        ${route.view === 'settings' ? html`<${SettingsView} onSaved=${(s) => { setSettings(s); applyAccent(s.accent); }} />`
          : route.view === 'kb' ? html`<${KnowledgeView} />`
          : html`<${InboxView} route=${route} counts=${counts} stats=${stats} settings=${settings} onMutate=${refresh} />`}
      </div>
      <${ToastContainer} />
    </div>`;
}

// ─── Chats ─────────────────────────────────────────────────────────────────────
function InboxView({ route, counts, stats, settings, onMutate }) {
  const folder = route.view === 'chat' ? null : route.folder;
  return html`
    <div class="flex-1 flex flex-col min-h-0">
    ${settings.id && !settings.notify_address && html`<div class="px-4 py-2 text-sm bg-[var(--brand-soft)] border-b border-[var(--border-soft)]">Nobody gets an email when a visitor needs a person. <a class="underline font-medium" href="#/settings">Add an address</a></div>`}
    ${settings.notify_address && settings.notify_error && html`<div class="px-4 py-2 text-sm bg-[var(--brand-soft)] border-b border-[var(--border-soft)]">The last email to ${settings.notify_address} did not go out: ${settings.notify_error} <a class="underline font-medium" href="#/settings">Settings</a></div>`}
    <div class="flex-1 flex min-h-0">
      <aside class="w-[200px] flex-shrink-0 border-r border-[var(--border-soft)] bg-[var(--surface)] hidden md:flex flex-col py-3">
        <div class="px-3 pb-2 label-eyebrow">Chats</div>
        <nav class="px-2 space-y-0.5">
          ${FOLDERS.map((f) => {
            const n = counts[f.id] || 0;
            const on = folder === f.id;
            return html`<a key=${f.id} href=${`#/inbox/${f.id}`}
              class=${`flex items-center gap-2.5 px-2.5 h-9 rounded-[var(--radius)] text-sm transition-colors ${on ? 'bg-[var(--brand-soft)] text-[var(--brand)] font-medium' : 'text-[var(--text-dim)] hover:bg-[var(--bg-tint)] hover:text-[var(--text)]'}`}>
              <${Icon} name=${f.icon} size=${15} /><span class="flex-1">${f.label}</span>
              ${n > 0 && html`<span class="text-[11px] tabular-nums text-[var(--text-faint)]">${n}</span>`}
            </a>`;
          })}
        </nav>
        <div class="mt-auto px-4 pt-4">
          <div class="rounded-[var(--radius)] border border-[var(--border-soft)] bg-[var(--bg-tint)] p-3 text-xs text-[var(--text-dim)] space-y-1.5">
            <div class="flex justify-between"><span>New today</span><span class="tabular-nums text-[var(--text)]">${stats.new_today || 0}</span></div>
            <div class="flex justify-between"><span>AI resolved</span><span class="tabular-nums text-[var(--text)]">${stats.ai_resolved || 0}</span></div>
            <div class="flex justify-between"><span>Waiting on you</span><span class="tabular-nums text-[var(--text)]">${stats.waiting || 0}</span></div>
          </div>
        </div>
      </aside>
      <${ChatList} folder=${folder || 'human'} activeId=${route.view === 'chat' ? route.id : null} />
      ${route.view === 'chat'
        ? html`<${ChatView} key=${route.id} id=${route.id} onMutate=${onMutate} />`
        : html`<section class="flex-1 hidden lg:flex flex-col items-center justify-center text-center px-8 bg-[var(--bg)]">
            <span class="h-14 w-14 rounded-[var(--radius-lg)] bg-[var(--bg-tint)] text-[var(--text-faint)] inline-flex items-center justify-center"><${Icon} name="message" size=${26} /></span>
            <h2 class="mt-4 text-lg font-semibold">Pick a chat</h2>
            <p class="mt-1.5 text-sm text-[var(--text-dim)] max-w-xs">${stats.waiting ? `${stats.waiting} chat${stats.waiting === 1 ? ' is' : 's are'} waiting on a human.` : 'The AI is holding the fort.'}</p>
          </section>`}
    </div>
    </div>`;
}

function ChatList({ folder, activeId }) {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [max, setMax] = useState(200);
  const load = useCallback(() => {
    const params = new URLSearchParams({ folder, max });
    if (q.trim()) params.set('q', q.trim());
    adminJSON(`/api/admin/chats?${params}`).then((d) => d && setData(d)).catch(() => setData({ chats: [] }));
  }, [folder, q, max]);
  useEffect(() => { setData(null); }, [folder, q]); // not for "Show older chats": the list stays where it is
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  const title = (FOLDERS.find((f) => f.id === folder) || {}).label || 'Chats';
  return html`
    <section class="w-full md:w-[340px] flex-shrink-0 border-r border-[var(--border-soft)] bg-[var(--bg)] flex flex-col min-h-0 ${activeId ? 'hidden lg:flex' : 'flex'}">
      <div class="h-14 flex items-center gap-2 px-4 border-b border-[var(--border-soft)] flex-shrink-0">
        <h2 class="font-semibold text-sm flex-1">${title}</h2>
        <span class="text-xs text-[var(--text-faint)] tabular-nums">${data ? data.chats.length : ''}</span>
      </div>
      <div class="px-3 py-2 border-b border-[var(--border-soft)]">
        <input value=${q} onChange=${(e) => setQ(e.target.value)} placeholder="Search chats…"
          class="h-9 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm focus-visible:outline-none focus-visible:border-[var(--brand)]" />
      </div>
      <div class="flex-1 overflow-y-auto">
        ${!data ? html`<div class="py-20 flex justify-center"><${Spinner} size=${20} /></div>`
          : data.chats.length === 0
            ? html`<div class="text-center py-20 px-6"><${Icon} name="check-circle" size=${28} class="mx-auto mb-3 text-[var(--text-faint)] opacity-60" /><p class="text-sm font-medium">Nothing here</p></div>`
            : data.chats.map((c) => {
                const sb = STATUS_BADGE[c.status] || STATUS_BADGE.open;
                return html`<a key=${c.id} href=${`#/c/${c.id}`}
                  class=${`block px-4 py-3 border-b border-[var(--border-soft)] transition-colors ${c.id === activeId ? 'bg-[var(--brand-soft)]' : 'hover:bg-[var(--bg-tint)]'}`}>
                  <div class="flex items-center gap-2 mb-1">
                    <${Avatar} name=${c.email || c.visitor_label} size=${24} />
                    <span class="text-sm font-medium truncate flex-1">${c.email || c.visitor_label}</span>
                    <span class="text-[11px] text-[var(--text-faint)]">${ago(c.last_message_at)}</span>
                  </div>
                  <div class="text-xs text-[var(--text-dim)] truncate">${c.last_message_role === 'ai' ? '🤖 ' : c.last_message_role === 'agent' ? '↩ ' : ''}${c.last_message_preview}</div>
                  <div class="flex items-center gap-1.5 mt-1.5"><${Badge} variant=${sb.variant}>${sb.label}<//>${c.page_url && html`<span class="text-[11px] text-[var(--text-faint)] truncate">${c.page_url.replace(/^https?:\/\//, '')}</span>`}</div>
                </a>`;
              })}
        ${data && data.chats.length >= max && max < 2000 && html`<button class="w-full min-h-[44px] text-sm text-[var(--text-dim)] hover:bg-[var(--bg-tint)]" onClick=${() => setMax(max + 400)}>Show older chats</button>`}
      </div>
    </section>`;
}

function ChatView({ id, onMutate }) {
  const [data, setData] = useState(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const threadRef = useRef(null);

  const load = useCallback(() => {
    adminJSON(`/api/admin/chats/${id}`).then((d) => d && setData(d)).catch(() => {});
  }, [id]);
  useEffect(() => { setData(null); load(); }, [id]);
  useEffect(() => { const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight; }, [data?.messages?.length]);

  async function send(keepOpen) {
    if (!body.trim() || busy) return;
    setBusy(true);
    const d = await adminJSON(`/api/admin/chats/${id}/reply`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body, keep_open: keepOpen, seen_id: data.messages.at(-1)?.id }),
    }).catch((e) => { toasts.push(e.message, { variant: 'error' }); return null; });
    setBusy(false);
    if (d) {
      setBody('');
      toasts.push(d.emailed ? 'Sent to the widget and their email' : d.email_failed ? 'Sent to the widget. The email did not go out.' : 'Sent to the widget', { variant: d.email_failed ? 'error' : 'success' });
      load(); onMutate();
    }
  }
  async function setStatus(status) {
    const d = await adminJSON(`/api/admin/chats/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) }).catch(() => null);
    if (d) { load(); onMutate(); }
  }

  if (!data) return html`<section class="flex-1 flex items-center justify-center bg-[var(--bg)]"><${Spinner} size=${22} /></section>`;
  const c = data.chat;
  const sb = STATUS_BADGE[c.status] || STATUS_BADGE.open;

  return html`
    <section class="flex-1 flex flex-col min-w-0 bg-[var(--bg)]">
      <div class="h-14 flex items-center gap-3 px-4 border-b border-[var(--border-soft)] flex-shrink-0">
        <a href="#/inbox/human" class="lg:hidden text-[var(--text-dim)]"><${Icon} name="arrow-left" size=${18} /></a>
        <div class="min-w-0 flex-1">
          <h1 class="font-semibold text-sm truncate">${c.email || c.visitor_label}</h1>
          <p class="text-xs text-[var(--text-faint)] truncate">${c.page_url || 'widget chat'}${c.email ? ` · ${c.visitor_label}` : ''}</p>
        </div>
        <${Badge} variant=${sb.variant}>${sb.label}<//>
        ${c.status !== 'closed'
          ? html`<button onClick=${() => setStatus('closed')} class="text-xs text-[var(--text-dim)] hover:text-[var(--text)] h-8 px-2.5 rounded-[var(--radius)] hover:bg-[var(--bg-tint)]">Close</button>`
          : html`<button onClick=${() => setStatus('human')} class="text-xs text-[var(--text-dim)] hover:text-[var(--text)] h-8 px-2.5 rounded-[var(--radius)] hover:bg-[var(--bg-tint)]">Reopen</button>`}
      </div>
      <div ref=${threadRef} class="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
        ${data.messages.map((m) => html`<div key=${m.id} class=${`flex gap-3 ${m.role !== 'visitor' ? 'flex-row-reverse' : ''}`}>
          <${Avatar} name=${m.role === 'visitor' ? (c.email || c.visitor_label) : (m.author || (m.role === 'ai' ? 'AI' : 'Team'))} size=${30} />
          <div class=${`flex-1 min-w-0 ${m.role !== 'visitor' ? 'flex flex-col items-end' : ''}`}>
            <div class=${`flex items-center gap-2 mb-1 ${m.role !== 'visitor' ? 'flex-row-reverse' : ''}`}>
              <span class="text-sm font-medium">${m.role === 'visitor' ? c.visitor_label : m.role === 'ai' ? 'AI answer' : (m.author || 'Team')}</span>
              ${m.role === 'ai' && m.meta && m.meta.confident === false && html`<${Badge} variant="warning">unsure<//>`}
              <span class="text-xs text-[var(--text-faint)]">${ago(m.created_at)}</span>
            </div>
            <div class=${`rounded-[var(--radius-lg)] border px-4 py-3 msg-body max-w-[88%] whitespace-pre-wrap text-sm ${m.role === 'visitor' ? 'bg-[var(--surface)] border-[var(--border)]' : m.role === 'ai' ? 'bg-[var(--bg-tint)] border-[var(--border-soft)]' : 'bg-[var(--brand-soft)] border-transparent'}`}>${m.body}</div>
            ${m.role === 'ai' && m.meta && (m.meta.articles || []).length > 0 && html`<div class="mt-1 text-[11px] text-[var(--text-faint)]">from: ${(m.meta.articles || []).join(' · ')}</div>`}
          </div>
        </div>`)}
      </div>
      <div class="border-t border-[var(--border-soft)] bg-[var(--surface)] p-3">
        <textarea value=${body} onChange=${(e) => setBody(e.target.value)} rows="3"
          placeholder=${c.email ? 'Reply — lands in the widget and their inbox…' : 'Reply — lands in the widget on their next poll…'}
          class="w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm resize-none focus-visible:outline-none focus-visible:border-[var(--brand)]"></textarea>
        <div class="flex items-center gap-2 mt-2">
          <p class="text-xs text-[var(--text-faint)] flex-1">Replying closes the chat unless you keep it open.</p>
          <${Button} size="sm" variant="secondary" loading=${busy} disabled=${!body.trim()} onClick=${() => send(true)}>Reply, keep open<//>
          <${Button} size="sm" loading=${busy} disabled=${!body.trim()} onClick=${() => send(false)}><${Icon} name="send" size=${14} /> Reply<//>
        </div>
      </div>
    </section>`;
}

// ─── Knowledge ─────────────────────────────────────────────────────────────────
function KnowledgeView() {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);
  const load = useCallback(() => adminJSON('/api/admin/articles').then((d) => d && setItems(d.articles)).catch(() => setItems([])), []);
  useEffect(() => { load(); }, []);

  async function save(row) {
    const isNew = !row.id;
    const d = await adminJSON(isNew ? '/api/admin/articles' : `/api/admin/articles/${row.id}`, {
      method: isNew ? 'POST' : 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: row.title, body: row.body, published: row.published }),
    }).catch((e) => { toasts.push(e.message, { variant: 'error' }); return null; });
    if (d) { setEditing(null); load(); toasts.push('Saved', { variant: 'success' }); }
  }
  async function del(id) {
    if (!confirm('Delete this article? The AI stops knowing whatever it said.')) return;
    await adminJSON(`/api/admin/articles/${id}`, { method: 'DELETE' }).catch(() => {});
    load();
  }
  async function openEditor(id) {
    if (!id) return setEditing({ title: '', body: '', published: true });
    const d = await adminJSON(`/api/admin/articles/${id}`).catch(() => null);
    if (d) setEditing(d.article);
  }

  return html`<div class="flex-1 overflow-y-auto bg-[var(--bg)]">
    <div class="max-w-2xl mx-auto px-5 sm:px-8 py-8">
      <div class="flex items-center justify-between mb-2">
        <h1 class="text-xl font-semibold">Knowledge base</h1>
        <${Button} onClick=${() => openEditor(null)}><${Icon} name="plus" size=${15} /> New article<//>
      </div>
      <p class="text-sm text-[var(--text-dim)] mb-6">These articles are everything the AI is allowed to know. Write them like answers to real questions.</p>
      ${!items ? html`<div class="py-20 flex justify-center"><${Spinner} size=${22} /></div>`
        : items.length === 0 ? html`<div class="text-center py-20 border border-dashed border-[var(--border)] rounded-[var(--radius-lg)]"><p class="font-medium">No articles yet</p><p class="text-sm text-[var(--text-faint)] mt-1">Until you add some, every chat goes straight to a human.</p></div>`
        : html`<div class="space-y-2">${items.map((a) => html`<div key=${a.id} class="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="flex items-center gap-2"><h3 class="font-medium text-sm">${a.title}</h3>${!a.published && html`<${Badge}>draft<//>`}</div>
                <p class="text-sm text-[var(--text-dim)] mt-1 line-clamp-2">${a.excerpt}</p>
              </div>
              <div class="flex items-center gap-1 flex-shrink-0">
                <button onClick=${() => openEditor(a.id)} class="h-8 w-8 inline-flex items-center justify-center rounded-[var(--radius)] text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-[var(--bg-tint)]"><${Icon} name="pen" size=${14} /></button>
                <button onClick=${() => del(a.id)} class="h-8 w-8 inline-flex items-center justify-center rounded-[var(--radius)] text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--bg-tint)]"><${Icon} name="trash" size=${14} /></button>
              </div>
            </div>
          </div>`)}</div>`}
    </div>
    ${editing && html`<${ArticleDialog} row=${editing} onClose=${() => setEditing(null)} onSave=${save} />`}
  </div>`;
}

function ArticleDialog({ row, onClose, onSave }) {
  const [title, setTitle] = useState(row.title || '');
  const [body, setBody] = useState(row.body || '');
  const [published, setPublished] = useState(row.published !== false);
  return html`<${Drawer} open=${true} onClose=${onClose} title=${row.id ? 'Edit article' : 'New article'} width="38rem"
    footer=${html`<${React.Fragment}>
      <label class="flex items-center gap-2 text-sm text-[var(--text-dim)] mr-auto cursor-pointer"><input type="checkbox" checked=${published} onChange=${(e) => setPublished(e.target.checked)} /> Published</label>
      <${Button} variant="ghost" onClick=${onClose}>Cancel<//>
      <${Button} disabled=${!title.trim()} onClick=${() => onSave({ ...row, title, body, published })}>Save<//>
    <//>`}>
    <div class="space-y-4">
      <${Field} label="Title" hint="Write it like the question a customer would ask."><${Input} value=${title} onChange=${(e) => setTitle(e.target.value)} placeholder="e.g. How do refunds work?" autoFocus /><//>
      <${Field} label="Answer" hint="Plain text. The AI quotes from this and only this."><${Textarea} value=${body} onChange=${(e) => setBody(e.target.value)} rows=${14} /><//>
    </div>
  <//>`;
}

// ─── Settings ──────────────────────────────────────────────────────────────────
function SettingsView({ onSaved }) {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { adminJSON('/api/admin/settings').then((d) => d && setForm(d.settings)).catch(() => {}); }, []);
  if (!form) return html`<div class="flex-1 flex items-center justify-center"><${Spinner} size=${22} /></div>`;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    setBusy(true);
    const d = await adminJSON('/api/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) }).catch((e) => { toasts.push(e.message, { variant: 'error' }); return null; });
    setBusy(false);
    if (d) { onSaved(d.settings); toasts.push('Settings saved', { variant: 'success' }); }
  }

  const embed = `<script src="${location.origin}/embed.js" async><\/script>`;
  return html`<div class="flex-1 overflow-y-auto bg-[var(--bg)]">
    <div class="max-w-2xl mx-auto px-5 sm:px-8 py-8 space-y-8">
      <div class="flex items-center justify-between">
        <h1 class="text-xl font-semibold">Settings</h1>
        <${Button} loading=${busy} onClick=${save}>Save changes<//>
      </div>

      <section class="space-y-4">
        <h2 class="text-sm font-semibold text-[var(--text-dim)]">Install</h2>
        <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3">
          <code class="text-xs break-all">${embed}</code>
          <button onClick=${() => { navigator.clipboard.writeText(embed).then(() => toasts.push('Copied', { variant: 'success' })); }} class="mt-2 text-xs text-[var(--brand)] hover:text-[var(--brand-ink)] font-medium block">Copy the tag</button>
        </div>
        <p class="text-xs text-[var(--text-faint)]">Paste before <code>&lt;/body&gt;</code> on any site. The bubble appears bottom right.</p>
      </section>

      <section class="space-y-4 border-t border-[var(--border-soft)] pt-6">
        <h2 class="text-sm font-semibold text-[var(--text-dim)]">Widget</h2>
        <${Field} label="Name" hint="The header of the chat panel."><${Input} value=${form.widget_name || ''} onChange=${(e) => set('widget_name', e.target.value)} /><//>
        <${Field} label="Greeting" hint="The first thing a visitor sees."><${Textarea} value=${form.greeting || ''} onChange=${(e) => set('greeting', e.target.value)} rows=${2} /><//>
        <div class="flex items-center gap-3">
          <input type="color" value=${/^#[0-9a-fA-F]{6}$/.test(form.accent || '') ? form.accent : '#5b8def'} onChange=${(e) => set('accent', e.target.value)} class="h-10 w-14 rounded-[var(--radius)] border border-[var(--border)] bg-transparent cursor-pointer" />
          <${Field} label="Accent" hint="Bubble + panel color on your site."><${Input} value=${form.accent || ''} onChange=${(e) => set('accent', e.target.value)} /><//>
        </div>
      </section>

      <section class="space-y-4 border-t border-[var(--border-soft)] pt-6">
        <h2 class="text-sm font-semibold text-[var(--text-dim)] flex items-center gap-1.5"><${Icon} name="zap" size=${13} /> AI answers</h2>
        <button onClick=${() => set('ai_enabled', !form.ai_enabled)} class="w-full flex items-center gap-3 text-left">
          <span class=${`relative h-6 w-10 rounded-full transition-colors flex-shrink-0 ${form.ai_enabled ? 'bg-[var(--brand)]' : 'bg-[var(--surface-3)]'}`}>
            <span class=${`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${form.ai_enabled ? 'left-[18px]' : 'left-0.5'}`}></span>
          </span>
          <span class="min-w-0"><span class="block text-sm font-medium">Answer instantly from the knowledge base</span><span class="block text-xs text-[var(--text-faint)]">Needs an AI key connected on your account (Setup → AI). The AI only answers from your published articles; anything it can't cover hands off to you.</span></span>
        </button>
      </section>

      <section class="space-y-4 border-t border-[var(--border-soft)] pt-6">
        <h2 class="text-sm font-semibold text-[var(--text-dim)]">Handoff</h2>
        <${Field} label="Notify address" hint="Where 'a visitor needs a human' emails go."><${Input} value=${form.notify_address || ''} onChange=${(e) => set('notify_address', e.target.value)} placeholder="team@yourdomain.com" /><//>
        <${Field} label="Offline note" hint="Shown when a chat hands off, inviting an email for the reply."><${Textarea} value=${form.offline_note || ''} onChange=${(e) => set('offline_note', e.target.value)} rows=${2} /><//>
      </section>
    </div>
  </div>`;
}

createRoot(document.getElementById('root')).render(html`<${App} />`);
