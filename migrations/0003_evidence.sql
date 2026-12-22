-- Source measurements are immutable. Refer to a precise study revision, never "latest".
CREATE TABLE sources (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, sourceVersion TEXT NOT NULL,
  locator TEXT NOT NULL, sha256 TEXT NOT NULL, method TEXT NOT NULL,
  nominal TEXT NOT NULL, tick TEXT NOT NULL, step TEXT NOT NULL, stride TEXT NOT NULL,
  tolerance TEXT NOT NULL, unit TEXT NOT NULL, author TEXT NOT NULL, createdAt TEXT NOT NULL
);
CREATE TABLE sourceLinks (
  sourceId TEXT NOT NULL REFERENCES sources(id), studyId TEXT NOT NULL REFERENCES studies(id),
  revision INTEGER NOT NULL CHECK(revision>0), author TEXT NOT NULL, createdAt TEXT NOT NULL,
  PRIMARY KEY(sourceId, studyId, revision)
);
-- A finding already records the study revision. Reassessments retain every edition.
CREATE TABLE assessments (
  id TEXT PRIMARY KEY, entryId TEXT NOT NULL REFERENCES entries(id),
  edition INTEGER NOT NULL CHECK(edition>0), umfVersion TEXT NOT NULL, claim TEXT NOT NULL,
  origin TEXT NOT NULL, horizon TEXT NOT NULL, metric TEXT NOT NULL, baseline TEXT NOT NULL,
  holdout TEXT NOT NULL, reason TEXT NOT NULL, result TEXT NOT NULL CHECK(result IN ('untested','inconclusive','supported','unsupported')),
  author TEXT NOT NULL, createdAt TEXT NOT NULL,
  UNIQUE(entryId,umfVersion,edition)
);
