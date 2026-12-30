// The project's front page — a live demo of the product. The widget is
// INSTALLED on this page (the same embed.js a customer would paste), so
// "try the bubble" is the whole pitch. Also shows the copy-paste snippet.

export const access = 'public';

import { html, doc, loadPublicSettings, absUrl } from 'lib/render.js';

export default async function (req, res) {
  const s = await loadPublicSettings();
  const embedUrl = absUrl(req, '/embed.js');
  const snippet = `<script src="${embedUrl}" async></script>`;

  const body = html`
    <main class="max-w-2xl mx-auto px-6 py-16 sm:py-24">
      <div class="flex items-center gap-3 mb-10">
        <span class="h-10 w-10 rounded-xl inline-flex items-center justify-center text-white" style="background:var(--brand)">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        </span>
        <span class="text-lg font-semibold">${s.widget_name}</span>
      </div>

      <h1 class="text-4xl sm:text-5xl font-bold tracking-tight leading-tight">This page has Live Chat.</h1>
      <p class="mt-5 text-lg text-[var(--text-dim)] leading-relaxed">
        The chat bubble in the corner is the product. Ask it something a customer would ask.
        It answers from the knowledge base articles in this project, and when it can't help,
        it hands the chat to a person and takes an email for the reply.
      </p>

      <div class="mt-10 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <h2 class="font-semibold">Install it on your site</h2>
        <p class="mt-1.5 text-sm text-[var(--text-dim)]">One tag, before <code>&lt;/body&gt;</code>. That's the whole integration.</p>
        <pre class="mt-4 rounded-xl bg-[#10121c] text-[#d5d9ea] text-[13px] leading-relaxed p-4 overflow-x-auto"><code>${snippet}</code></pre>
      </div>

      <div class="mt-8 grid sm:grid-cols-3 gap-4 text-sm">
        <div class="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div class="font-medium">Answers from your docs</div>
          <p class="mt-1 text-[var(--text-dim)]">The AI only speaks from articles you wrote. No invented product facts.</p>
        </div>
        <div class="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div class="font-medium">Humans one click away</div>
          <p class="mt-1 text-[var(--text-dim)]">Handoff pings your team by email. Replies land back in the widget, or in the visitor's inbox.</p>
        </div>
        <div class="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div class="font-medium">Yours</div>
          <p class="mt-1 text-[var(--text-dim)]">Chats, knowledge base, and widget live in your project, on your Postgres.</p>
        </div>
      </div>

      <p class="mt-12 text-sm text-[var(--text-faint)]">Team? The inbox is at <a class="underline hover:text-[var(--text)]" href="/admin">/admin</a>.</p>
    </main>
    ${html.raw(`<script src="/embed.js" async></script>`)}
  `;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(doc({
    title: `${s.widget_name} · Live Chat`,
    description: 'A live chat widget you own. Instant answers from your docs, humans one click away.',
    accent: s.accent,
    url: absUrl(req, '/'),
  }, String(body)));
}
