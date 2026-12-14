CREATE TABLE IF NOT EXISTS guide_content (
  id integer PRIMARY KEY CHECK (id = 1),
  revision integer NOT NULL,
  edits text NOT NULL
);
