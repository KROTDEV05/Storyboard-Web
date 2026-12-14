CREATE TABLE IF NOT EXISTS shoot_notebook_entries (
  id text PRIMARY KEY NOT NULL,
  scope text NOT NULL,
  target text NOT NULL,
  kind text NOT NULL CHECK(kind IN ('note', 'comment')),
  author text NOT NULL,
  body text NOT NULL,
  created_at integer NOT NULL,
  updated_at integer NOT NULL,
  revision integer NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS shoot_notebook_entries_feed
  ON shoot_notebook_entries(scope, target, created_at DESC, id DESC);

