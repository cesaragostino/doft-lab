-- The shared work order has a revision independent of studies, entries and approvals.
CREATE TABLE agenda (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL CHECK (revision > 0),
  items TEXT NOT NULL CHECK (json_valid(items) AND json_type(items) = 'array'),
  author TEXT NOT NULL,
  createdAt TEXT NOT NULL
);
