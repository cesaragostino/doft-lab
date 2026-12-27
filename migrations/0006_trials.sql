-- Keep the original experiment and its study revision as the unit of discussion.
ALTER TABLE entries ADD COLUMN trialOutcome TEXT
  CHECK (trialOutcome IN ('positive','negative','undetected','inconclusive'));
ALTER TABLE entries ADD COLUMN trialSummary TEXT;
ALTER TABLE entries ADD COLUMN trialLimit TEXT;
ALTER TABLE entries ADD COLUMN trialSource TEXT CHECK (
  (trialOutcome IS NULL AND trialSummary IS NULL AND trialLimit IS NULL AND trialSource IS NULL)
  OR (kind = 'experiment' AND trialOutcome IS NOT NULL
    AND trialSummary IS NOT NULL AND length(trim(trialSummary)) BETWEEN 1 AND 500
    AND trialLimit IS NOT NULL AND length(trim(trialLimit)) BETWEEN 1 AND 1000
    AND (trialSource IS NULL OR length(trim(trialSource)) BETWEEN 1 AND 300))
);

-- A reply can only reference another post on the very same experiment.
CREATE TABLE discussions (
  id TEXT PRIMARY KEY NOT NULL,
  entryId TEXT NOT NULL REFERENCES entries(id),
  parentId TEXT CHECK(parentId IS NULL OR parentId <> id),
  body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 5000),
  author TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  UNIQUE(entryId, id),
  FOREIGN KEY (entryId, parentId) REFERENCES discussions(entryId, id)
);
