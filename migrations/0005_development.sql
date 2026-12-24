-- Clearing a start date preserves the revision so stale edits cannot restart work.
CREATE TABLE development (
  studyId TEXT PRIMARY KEY NOT NULL REFERENCES studies(id),
  startedOn TEXT CHECK (
    startedOn IS NULL OR (startedOn >= '0001-01-01' AND date(startedOn, '+0 days') IS startedOn)
  ),
  revision INTEGER NOT NULL CHECK (revision > 0),
  author TEXT NOT NULL,
  createdAt TEXT NOT NULL
);
