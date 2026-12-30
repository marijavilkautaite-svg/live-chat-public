-- Demo data: "Lumen" runs Doorbell on their site. Four published knowledge
-- articles (what the AI is allowed to know), three chats showing the three
-- lives of a conversation: resolved instantly by the AI, handed off to a
-- human, and closed after an agent reply. All emails @example.com; the team
-- replaces everything. Idempotent: chats seed only into an empty table.

UPDATE settings SET
  widget_name  = 'Lumen Support',
  accent       = '#5b8def',
  greeting     = 'Hi! Ask us anything — the answer is usually instant.',
  ai_enabled   = TRUE,
  offline_note = 'Leave your email and we''ll reply there if you step away.'
WHERE id = 1;

INSERT INTO kb_articles (title, body, published)
SELECT * FROM (VALUES
  ('How do refunds work?',
   E'We offer a full refund within 30 days of purchase, no questions asked.\n\nTo request one, reply to your receipt email or ask here in chat with the email you bought with. Refunds are processed the same day and typically appear on your statement within 5-10 business days depending on your bank.\n\nAnnual plans are refunded pro rata after the first 30 days.',
   TRUE),
  ('Can I export my data?',
   E'Yes, everything you''ve put into Lumen can leave with you.\n\nGo to Settings → Data → Export and choose CSV or JSON. Exports cover all projects, comments, and attachments. You''ll get a download link by email within a few minutes.\n\nExports are available on every plan, including after you cancel — your account stays in read-only mode for 90 days.',
   TRUE),
  ('Do you have a free plan?',
   E'Lumen is free for up to 3 team members and 2 projects, forever.\n\nThe Pro plan ($12 per member per month) removes those limits and adds version history, priority support, and SSO. You can try Pro free for 14 days — no card required. When the trial ends you drop back to the free plan automatically, nothing is deleted.',
   TRUE),
  ('How do I add teammates?',
   E'Invite teammates from Settings → Team → Invite. They get an email link and join with their own login.\n\nOn the free plan you can have up to 3 members. Owners and admins can invite; members can''t. If an invite lands in spam, you can copy the invite link directly from the pending list and send it yourself.',
   TRUE)
) AS a(title, body, published)
WHERE NOT EXISTS (SELECT 1 FROM kb_articles);

DO $$
DECLARE cid BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM chats) THEN RETURN; END IF;

  -- 1. Resolved instantly by the AI — the happy path, closed, zero human time.
  INSERT INTO chats (public_key, status, visitor_label, page_url, last_message_at, last_message_preview, last_message_role, created_at)
  VALUES (replace(gen_random_uuid()::text, '-', ''), 'closed', 'Visitor #101', 'https://lumen.example.com/pricing', now() - interval '3 hours', 'We offer a full refund within 30 days of purchase, no questions asked. To request one, reply to your receipt email or ask here…', 'ai', now() - interval '3 hours')
  RETURNING id INTO cid;
  INSERT INTO chat_messages (chat_id, role, body, meta, created_at) VALUES
    (cid, 'visitor', 'what happens if I buy and it does not work out, can I get my money back', NULL, now() - interval '3 hours 2 minutes'),
    (cid, 'ai', E'Yes — there''s a full refund within 30 days of purchase, no questions asked. Reply to your receipt email or ask right here with the email you bought with, and it''s processed the same day (5-10 business days to show on your statement).\n\nAnnual plans are refunded pro rata after the first 30 days.', '{"articles": ["How do refunds work?"], "confident": true}'::jsonb, now() - interval '3 hours 1 minute');

  -- 2. Handed off — the AI knew it didn't know; the team owes a reply NOW.
  INSERT INTO chats (public_key, status, visitor_label, email, page_url, notified_at, last_message_at, last_message_preview, last_message_role, created_at)
  VALUES (replace(gen_random_uuid()::text, '-', ''), 'human', 'Visitor #102', 'sam.rivera@example.com', 'https://lumen.example.com/enterprise', now() - interval '25 minutes', now() - interval '25 minutes', 'Do you support SAML with Okta specifically, and can we get an MSA redlined by our legal team before…', 'visitor', now() - interval '28 minutes')
  RETURNING id INTO cid;
  INSERT INTO chat_messages (chat_id, role, body, meta, created_at) VALUES
    (cid, 'visitor', 'Do you support SAML with Okta specifically, and can we get an MSA redlined by our legal team before we commit to the annual plan?', NULL, now() - interval '28 minutes'),
    (cid, 'ai', 'That''s one for a person — SSO details and legal terms aren''t something I want to guess at. I''ve pinged the team; they''ll reply right here. If you might step away, leave your email and the answer will find you.', '{"articles": [], "confident": false}'::jsonb, now() - interval '27 minutes');

  -- 3. Agent replied earlier today — closed, reply also went to the visitor's email.
  INSERT INTO chats (public_key, status, visitor_label, email, page_url, notified_at, last_message_at, last_message_preview, last_message_role, created_at)
  VALUES (replace(gen_random_uuid()::text, '-', ''), 'closed', 'Visitor #98', 'mira.a@example.com', 'https://lumen.example.com/docs/imports', now() - interval '7 hours', now() - interval '5 hours', 'Just checked with the team: .numbers files aren''t supported directly, but exporting to CSV from Numbers keeps all your…', 'agent', now() - interval '8 hours')
  RETURNING id INTO cid;
  INSERT INTO chat_messages (chat_id, role, body, meta, created_at) VALUES
    (cid, 'visitor', 'Can I import an Apple Numbers spreadsheet? The docs only mention Excel and CSV.', NULL, now() - interval '8 hours'),
    (cid, 'ai', 'The import docs cover Excel and CSV, and I don''t see Numbers mentioned — rather than guess, I''ll get a person to confirm what works best for Numbers files.', '{"articles": ["Can I export my data?"], "confident": false}'::jsonb, now() - interval '8 hours'),
    (cid, 'agent', E'Just checked with the team: .numbers files aren''t supported directly, but exporting to CSV from Numbers (File → Export To → CSV) keeps all your columns intact and imports cleanly.\n\nIf anything looks off after the import, send me the file and I''ll take a look.', NULL, now() - interval '5 hours');
  UPDATE chat_messages SET author = 'Avery Quinn' WHERE chat_id = cid AND role = 'agent';
END $$;
