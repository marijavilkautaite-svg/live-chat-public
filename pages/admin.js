// The console's address: /admin — a clean URL, no .html. This tiny
// server-rendered shell is all the route does; the actual app is
// public/admin.js (+ components.js). Public on purpose: the skeleton
// carries no data, and every /api/admin/* call is admin-gated.

export const access = 'public';

export default async function (req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Live Chat · Chats</title>
  <meta name="robots" content="noindex">
  <meta name="color-scheme" content="dark light">
  <link rel="preconnect" href="https://rsms.me/">
  <link rel="stylesheet" href="https://rsms.me/inter/inter.css">
  <link rel="stylesheet" href="/theme.css">
  <script src="https://cdn.tailwindcss.com"><\/script>
  <script src="https://unpkg.com/react@18.3.1/umd/react.production.min.js" crossorigin><\/script>
  <script src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js" crossorigin><\/script>
  <script src="https://unpkg.com/htm@3.1.1/dist/htm.umd.js" crossorigin><\/script>
</head>
<body class="min-h-screen antialiased">
  <div id="root"></div>
  <script src="/components.js"><\/script>
  <script type="module" src="/admin.js"><\/script>
</body>
</html>`);
}
