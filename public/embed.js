/*
 * Doorbell embed — the one tag a site owner pastes:
 *
 *   <script src="https://YOUR-PROJECT.hatchable.site/embed.js" async></script>
 *
 * Injects a floating chat button and a hidden iframe pointing at /widget on
 * this project. No dependencies, no cookies on the host page, nothing global
 * except window.Doorbell { open, close }. The accent color comes from the
 * widget settings at runtime, so rebranding never touches the host site.
 */
(function () {
  if (window.__doorbell) return;
  window.__doorbell = true;

  // This script's own src tells us where the project lives.
  var script = document.currentScript || (function (s) { return s[s.length - 1]; })(document.getElementsByTagName('script'));
  var origin;
  try { origin = new URL(script.src).origin; } catch (e) { return; }

  var open = false, loaded = false;

  var frame = document.createElement('iframe');
  frame.title = 'Chat';
  frame.style.cssText = 'position:fixed;bottom:92px;right:20px;width:372px;height:560px;max-height:calc(100vh - 120px);max-width:calc(100vw - 40px);border:0;border-radius:16px;box-shadow:0 12px 48px rgba(10,12,30,.28);z-index:2147483000;display:none;background:#fff;';

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Open chat');
  btn.style.cssText = 'position:fixed;bottom:20px;right:20px;width:56px;height:56px;border:0;border-radius:50%;background:#5b8def;color:#fff;cursor:pointer;box-shadow:0 6px 24px rgba(10,12,30,.3);z-index:2147483001;display:flex;align-items:center;justify-content:center;transition:transform .15s ease;';
  btn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  btn.onmouseenter = function () { btn.style.transform = 'scale(1.06)'; };
  btn.onmouseleave = function () { btn.style.transform = 'scale(1)'; };

  var CHAT_ICON = btn.innerHTML;
  var CLOSE_ICON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>';

  function setOpen(next) {
    open = next;
    if (open && !loaded) { frame.src = origin + '/widget'; loaded = true; }
    frame.style.display = open ? 'block' : 'none';
    btn.innerHTML = open ? CLOSE_ICON : CHAT_ICON;
    btn.setAttribute('aria-label', open ? 'Close chat' : 'Open chat');
  }
  btn.addEventListener('click', function () { setOpen(!open); });

  // Pick up the accent so the bubble matches the widget without a config step.
  fetch(origin + '/api/widget/boot').then(function (r) { return r.json(); }).then(function (d) {
    var accent = d && d.widget && d.widget.accent;
    if (accent && /^#[0-9a-fA-F]{6}$/.test(accent)) btn.style.background = accent;
  }).catch(function () {});

  function mount() {
    document.body.appendChild(frame);
    document.body.appendChild(btn);
  }
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);

  window.Doorbell = { open: function () { setOpen(true); }, close: function () { setOpen(false); } };
})();
