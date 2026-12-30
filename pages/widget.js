// The widget frame — what lives inside the iframe embed.js injects. Fully
// self-contained: server-rendered shell, ~3KB of inline CSS, vanilla JS chat
// with a 2.5s poll. No tailwind, no framework, no fonts — it loads on other
// people's websites and must feel weightless.
//
// The visitor's only credential is the chat key minted on first send, kept in
// localStorage, passed to /api/widget/*. Status drives the little presence
// line: open = "instant answers", human = waiting for a person.

export const access = 'public';

import { loadPublicSettings } from 'lib/render.js';

export default async function (req, res) {
  const s = await loadPublicSettings();
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const accent = /^#[0-9a-fA-F]{6}$/.test(s.accent || '') ? s.accent : '#5b8def';

  // Inside a script tag, so a "<" in the owner's own text must not end it.
  const js = (v) => JSON.stringify(String(v || '')).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(s.widget_name)}</title>
<style>
  :root { --brand: ${accent}; }
  * { box-sizing: border-box; margin: 0; }
  html, body { height: 100%; }
  body { font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #fff; color: #1a1d27; display: flex; flex-direction: column; }
  header { background: var(--brand); color: #fff; padding: 14px 16px; }
  header h1 { font-size: 15px; font-weight: 600; }
  header p { font-size: 12px; opacity: .85; margin-top: 2px; }
  #thread { flex: 1; overflow-y: auto; padding: 14px 12px; display: flex; flex-direction: column; gap: 10px; background: #f6f7fa; }
  .msg { max-width: 85%; padding: 9px 12px; border-radius: 14px; white-space: pre-wrap; word-wrap: break-word; }
  .msg.visitor { align-self: flex-end; background: var(--brand); color: #fff; border-bottom-right-radius: 4px; }
  .msg.bot { align-self: flex-start; background: #fff; border: 1px solid #e4e6ee; border-bottom-left-radius: 4px; }
  .msg .who { display: block; font-size: 11px; opacity: .6; margin-bottom: 3px; }
  .sys { align-self: center; font-size: 11.5px; color: #767c8f; text-align: center; padding: 0 12px; }
  .typing { align-self: flex-start; color: #767c8f; font-size: 12px; padding: 4px 12px; }
  .retry:disabled { opacity: .5; }
  .retry { max-width: 85%; padding: 9px 14px; overflow-wrap: anywhere; }
  .fresh { align-self: center; min-height: 44px; border: 1px solid #d6d9e4; background: #fff; border-radius: 10px; padding: 8px 14px; font: inherit; cursor: pointer; }
  form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #e4e6ee; background: #fff; }
  textarea { flex: 1; resize: none; border: 1px solid #d6d9e4; border-radius: 10px; padding: 8px 10px; font: inherit; font-size: 16px; max-height: 90px; }
  textarea:focus { outline: 2px solid var(--brand); outline-offset: 1px; }
  button.send { border: 0; background: var(--brand); color: #fff; border-radius: 10px; padding: 0 14px; font: inherit; font-weight: 600; cursor: pointer; }
  button.send:disabled { opacity: .5; cursor: default; }
  .footer-row { display: flex; align-items: center; justify-content: space-between; padding: 6px 12px 8px; background: #fff; }
  .footer-row a, .footer-row button.link { font-size: 11.5px; color: #767c8f; background: none; border: 0; cursor: pointer; padding: 0; font-family: inherit; }
  .footer-row a:hover, .footer-row button.link:hover { color: #1a1d27; }
  #emailRow { display: none; gap: 6px; padding: 8px 10px; background: #fffbe8; border-top: 1px solid #f0e6b8; }
  #emailRow input { flex: 1; border: 1px solid #d6d9e4; border-radius: 8px; padding: 6px 9px; font: inherit; font-size: 16px; min-width: 0; }
  #emailRow button { border: 0; background: #1a1d27; color: #fff; border-radius: 8px; padding: 0 12px; font-size: 12.5px; cursor: pointer; }
</style></head><body>
<header><h1>${esc(s.widget_name)}</h1><p id="presence">Usually replies instantly</p></header>
<div id="thread" role="log" aria-label="Messages"></div>
<div id="emailRow"><input id="emailInput" type="email" aria-label="Your email" placeholder="you@example.com"><button id="emailSave" type="button">Notify me</button></div>
<form id="composer"><textarea id="input" rows="1" aria-label="Message" placeholder="Write a message…"></textarea><button class="send" id="sendBtn" type="submit">Send</button></form>
<div class="footer-row"><button class="link" id="humanBtn" type="button">Talk to a human</button><a href="https://hatchable.com" target="_blank" rel="noopener">Live Chat</a></div>
<script>
(function () {
  var GREETING = ${js(s.greeting)};
  var OFFLINE = ${js(s.offline_note)};
  var KEY = null;
  try { KEY = localStorage.getItem('doorbell_chat'); } catch (e) {}
  var lastId = 0, status = 'open', polling = null, busy = false, reading = false, wantHuman = false;
  var mine = {}, failed = null; // own messages on their way, by ref; the last one that failed

  var thread = document.getElementById('thread');
  var input = document.getElementById('input');
  var sendBtn = document.getElementById('sendBtn');
  var presence = document.getElementById('presence');
  var emailRow = document.getElementById('emailRow');

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function scroll() { thread.scrollTop = thread.scrollHeight; }
  function addMsg(m) {
    if (m.id && m.id <= lastId) return;
    if (m.id) lastId = m.id;
    var own = m.client_ref && mine[m.client_ref];
    if (own) { delete mine[m.client_ref]; own.parentNode && own.parentNode.removeChild(own); }
    if (m.client_ref && failed && failed.ref === m.client_ref) { if (input.value.trim() === failed.body) input.value = ''; failed = null; }
    var isMine = m.role === 'visitor';
    var node = el('div', 'msg ' + (isMine ? 'visitor' : 'bot'));
    if (!isMine) node.appendChild(el('span', 'who', m.role === 'agent' ? (m.author || 'The team') : 'Instant answer'));
    node.appendChild(document.createTextNode(m.body));
    var last = thread.lastChild; thread.insertBefore(node, last && last.className === 'typing' ? last : null); scroll();
  }
  function addSys(text) { thread.appendChild(el('div', 'sys', text)); scroll(); }
  function setStatus(next) {
    if (next === status) return;
    status = next;
    if (status === 'human') {
      presence.textContent = 'Waiting for a person';
      addSys("A person will pick this up. " + (OFFLINE || 'Leave your email to get the reply if you step away.'));
      emailRow.style.display = 'flex';
    } else if (status === 'closed') {
      presence.textContent = 'Chat closed — write to reopen';
    } else {
      presence.textContent = 'Usually replies instantly';
    }
  }

  // A server that never answers must not block the widget.
  function api(path, opts, ms) {
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, ms || 15000);
    return fetch(path, Object.assign({ signal: stop.signal }, opts)).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error || ''); e.status = r.status; e.full = d.full; throw e; }
        return d;
      });
    }).finally(function () { clearTimeout(timer); });
  }
  function newRef() { var a = new Uint8Array(16), s = ''; crypto.getRandomValues(a); for (var i = 0; i < a.length; i++) s += (a[i] + 256).toString(16).slice(1); return s; }
  // Another tab may be on another chat by now: its key stays.
  function forget() {
    try { if (localStorage.getItem('doorbell_chat') === KEY) localStorage.removeItem('doorbell_chat'); } catch (e) {}
    KEY = null; lastId = 0; emailRow.style.display = 'none'; setStatus('open');
  }

  function boot() {
    addMsg({ role: 'ai', author: '', body: GREETING });
    lastId = 0; // greeting is client-side only, never counted against the poll
    if (!KEY) return;
    var key = KEY;
    api('/api/widget/boot?chat=' + encodeURIComponent(key)).then(function (d) {
      if (key !== KEY) return; // a new chat began meanwhile
      if (!d.chat) return forget();
      (d.messages || []).forEach(addMsg);
      setStatus(d.chat.status);
      startPoll();
    }).catch(startPoll);
  }

  function poll() {
    var key = KEY;
    return api('/api/widget/messages?chat=' + encodeURIComponent(key) + '&after=' + lastId).then(function (d) {
      if (key !== KEY) return;
      (d.messages || []).forEach(addMsg);
      setStatus(d.status);
      return true;
    }).catch(function (e) { if (e.status === 404 && key === KEY) forget(); });
  }
  function startPoll() {
    if (polling || !KEY) return;
    polling = setInterval(function () { if (KEY && !reading) { reading = true; poll().finally(function () { reading = false; }); } }, 2500);
  }

  // Messages without an answer while there is no chat yet. One may have arrived
  // and begun a chat: the next one names them, so it goes into the same chat.
  var lost = [];
  function lock(on) { busy = on; sendBtn.disabled = on; thread.querySelectorAll('.retry').forEach(function (n) { n.disabled = on; }); }

  // ok runs once it is stored. A message shown before that is replaced by the
  // server's own copy, found by its ref, whichever answer brings it first.
  function send(payload, ok) {
    if (busy) return false;
    lock(true);
    if (KEY) payload.chat = KEY;
    else if (lost.length) payload.refs = lost.slice(-20);
    if (wantHuman && payload.body) payload.want_human = true;
    payload.page_url = document.referrer || '';
    var typing = el('div', 'typing', '…');
    if (payload.body) {
      if (!payload.ref) { payload.ref = failed && failed.body === payload.body ? failed.ref : newRef(); failed = null; }
      drop(mine[payload.ref]);
      mine[payload.ref] = el('div', 'msg visitor', payload.body);
      thread.appendChild(mine[payload.ref]); thread.appendChild(typing); scroll();
    }
    function drop(n) { if (n && n.parentNode) n.parentNode.removeChild(n); }
    api('/api/widget/messages', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    }, 60000).then(function (d) {
      // A repeat may name an older chat. The one on the screen stays.
      if (d.chat && d.chat !== KEY && !(d.repeat && KEY)) { KEY = d.chat; lastId = 0; try { localStorage.setItem('doorbell_chat', KEY); } catch (e) {} }
      if (KEY) lost = [];
      if (payload.want_human) wantHuman = false;
      // From the server, in its order: a reply may have come in between.
      return poll().then(function (read) { drop(typing); if (KEY && !read) setStatus(d.status); if (ok) ok(); startPoll(); });
    }).catch(function (e) {
      drop(typing);
      if (payload.ref && !mine[payload.ref]) return; // the poll has shown it meanwhile: it did arrive
      if (payload.ref) {
        if (!KEY && lost.indexOf(payload.ref) < 0) lost.push(payload.ref);
        drop(mine[payload.ref]); delete mine[payload.ref];
        if (!input.value) { input.value = payload.body; failed = { ref: payload.ref, body: payload.body }; }
        else { // the box has the next message already: this one waits in the thread
          var retry = mine[payload.ref] = el('button', 'fresh retry', 'Not sent: "' + payload.body + '" Send again'); retry.type = 'button';
          retry.addEventListener('click', function () { send({ body: payload.body, ref: payload.ref }); });
          thread.appendChild(retry); scroll();
        }
      }
      if (e.full) return full();
      addSys(e.status === 429 && e.message ? e.message : 'That did not go through. Please try again.');
    }).finally(function () { lock(false); });
    return true;
  }

  // The old chat stays, a reply may still come. A new one starts on request.
  function full() {
    addSys('This chat is full. Replies still arrive here.');
    var b = el('button', 'fresh', 'Start a new chat'); b.type = 'button';
    b.addEventListener('click', function () { 
      var waiting = thread.querySelectorAll('.retry');
      forget(); thread.textContent = ''; addMsg({ role: 'ai', author: '', body: GREETING }); lastId = 0;
      waiting.forEach(function (n) { thread.appendChild(n); }); // not sent yet: not lost either
      input.focus();
    });
    thread.appendChild(b); scroll();
  }

  document.getElementById('composer').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    if (send({ body: text })) input.value = '';
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); document.getElementById('composer').dispatchEvent(new Event('submit', { cancelable: true })); }
  });
  document.getElementById('humanBtn').addEventListener('click', function () {
    if (status === 'human') return;
    if (!KEY) { // nothing written yet: a person needs a question to answer
      if (!wantHuman) addSys('Write your question, and a person will answer it.');
      wantHuman = true; input.focus(); return;
    }
    send({ want_human: true });
  });
  document.getElementById('emailSave').addEventListener('click', function () {
    var field = document.getElementById('emailInput'), v = field.value.trim();
    if (!v) return;
    if (!field.checkValidity() || !/^[^@ ]+@[^@ ]+[.][^@ ]+$/.test(v)) { addSys('Please check the email address.'); return; }
    send({ email: v }, function () {
      emailRow.style.display = 'none';
      addSys('Got it. Replies will also go to ' + v + '.');
    });
  });

  // Tell the host page we're alive (embed.js shows the panel once ready).
  try { parent.postMessage({ doorbell: 'ready' }, '*'); } catch (e) {}
  boot();
})();
</script></body></html>`);
}
