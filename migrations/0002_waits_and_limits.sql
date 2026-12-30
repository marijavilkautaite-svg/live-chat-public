-- What the widget did, for the ceilings per visitor, per hour and per day.
-- `who` is a salted hash of the visitor's address; rows go after two days.
CREATE TABLE IF NOT EXISTS widget_usage (
  id         BIGSERIAL PRIMARY KEY,
  kind       TEXT NOT NULL,
  who        TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_widget_usage ON widget_usage (kind, created_at);

ALTER TABLE settings ADD COLUMN IF NOT EXISTS visitor_salt TEXT DEFAULT gen_random_uuid()::text;
-- Why the last mail to the team did not go out; empty again after one that did.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS notify_error TEXT;

-- Made by the widget for each message, so sending it again can't store it twice.
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS client_ref TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_messages_ref ON chat_messages (client_ref);
