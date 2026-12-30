-- Doorbell — a live chat widget you own. Four tables. A visitor opens the
-- bubble, messages land in a chat, the AI answers from kb_articles when it
-- can, and status walks open → human (the team is needed) → closed. The
-- visitor's capability is `public_key` — random, unguessable, held in their
-- browser's localStorage; the widget API authenticates with it and nothing
-- else. See AGENTS.md before changing the answer pipeline.

-- ─── settings ────────────────────────────────────────────────────────────
-- Single row (id = 1). `accent` drives the bubble + widget theme at runtime.
-- `ai_enabled` gates the auto-answer pass (and only matters when an AI key
-- is connected on the account). `notify_address` is where handoff emails go.
CREATE TABLE settings (
  id             INTEGER PRIMARY KEY DEFAULT 1,
  widget_name    TEXT NOT NULL DEFAULT 'Support',
  accent         TEXT NOT NULL DEFAULT '#5b8def',
  greeting       TEXT NOT NULL DEFAULT 'Hi! Ask us anything — the answer is usually instant.',
  ai_enabled     BOOLEAN NOT NULL DEFAULT TRUE,
  notify_address TEXT,                                  -- handoff notifications (required for handoff email)
  offline_note   TEXT NOT NULL DEFAULT 'Leave your email and we''ll reply there if you step away.',
  site_origin    TEXT,                                  -- captured on first widget boot; lets emails link the console
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT settings_singleton CHECK (id = 1)
);

-- ─── kb_articles ─────────────────────────────────────────────────────────
-- The knowledge the AI answers from — and ONLY from. `search` is a generated
-- tsvector so retrieval is one indexed query; publish/unpublish controls
-- what the widget can see without deleting drafts.
CREATE TABLE kb_articles (
  id         BIGSERIAL PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  published  BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  search     TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(body, '')), 'B')
  ) STORED
);
CREATE INDEX idx_kb_search ON kb_articles USING GIN (search);

-- ─── chats ───────────────────────────────────────────────────────────────
-- One row per widget conversation. status: 'open' (AI is fielding it),
-- 'human' (handed off — the team owes a reply), 'closed'. `email` appears
-- when the visitor leaves one for follow-up; `notified_at` dedupes the
-- team-handoff email; `last_*` are denormalized for the console list.
CREATE TABLE chats (
  id            BIGSERIAL PRIMARY KEY,
  public_key    TEXT NOT NULL UNIQUE,             -- the visitor's capability (localStorage)
  status        TEXT NOT NULL DEFAULT 'open',     -- open | human | closed
  visitor_label TEXT NOT NULL DEFAULT '',         -- "Visitor #83" style handle, assigned at create
  email         TEXT,                             -- optional, for offline follow-up
  page_url      TEXT,                             -- where the widget was opened
  notified_at   TIMESTAMPTZ,                      -- team handoff email sent (once per chat)
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_preview TEXT NOT NULL DEFAULT '',
  last_message_role    TEXT NOT NULL DEFAULT 'visitor',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chat_status CHECK (status IN ('open', 'human', 'closed'))
);
CREATE INDEX idx_chats_status ON chats(status, last_message_at DESC);

-- ─── chat_messages ───────────────────────────────────────────────────────
-- The transcript. role: 'visitor', 'ai' (auto-answer; meta carries the
-- article ids it cited), or 'agent' (a human replied from the console).
CREATE TABLE chat_messages (
  id         BIGSERIAL PRIMARY KEY,
  chat_id    BIGINT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  role       TEXT NOT NULL,
  author     TEXT NOT NULL DEFAULT '',             -- agent handle when role='agent'
  body       TEXT NOT NULL,
  meta       JSONB,                                -- role='ai': { article_ids: [...], confident: bool }
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT msg_role CHECK (role IN ('visitor', 'ai', 'agent'))
);
CREATE INDEX idx_chat_messages ON chat_messages(chat_id, id);

INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
