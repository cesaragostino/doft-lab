-- Studies are versioned. Journal entries and approvals are append-only.
CREATE TABLE studies (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  question TEXT NOT NULL,
  topic TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('idea', 'active', 'review', 'closed')),
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  author TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0)
);

CREATE TABLE history (
  id TEXT NOT NULL REFERENCES studies(id),
  title TEXT NOT NULL,
  question TEXT NOT NULL,
  topic TEXT NOT NULL,
  status TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  author TEXT NOT NULL,
  revision INTEGER NOT NULL,
  PRIMARY KEY (id, revision)
);

CREATE TABLE entries (
  id TEXT PRIMARY KEY NOT NULL,
  studyId TEXT NOT NULL REFERENCES studies(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'hypothesis', 'experiment', 'finding', 'comment')),
  verdict TEXT CHECK (verdict IN ('observation', 'supported', 'inconclusive', 'unsupported', 'withdrawn')),
  author TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  CHECK ((kind = 'finding') = (verdict IS NOT NULL))
);

CREATE TABLE files (
  id TEXT PRIMARY KEY NOT NULL,
  studyId TEXT NOT NULL REFERENCES studies(id),
  name TEXT NOT NULL,
  size INTEGER NOT NULL CHECK (size BETWEEN 1 AND 20971520),
  author TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE approvals (
  studyId TEXT NOT NULL REFERENCES studies(id),
  revision INTEGER NOT NULL,
  author TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  PRIMARY KEY (studyId, revision, author)
);
