-- An optional assessment of the study's own goal belongs to that closed revision.
-- Existing studies and their history remain unassessed.
ALTER TABLE studies ADD COLUMN studyOutcome TEXT CHECK (
  studyOutcome IS NULL OR
  (status = 'closed' AND studyOutcome IN ('achieved','partial','failed','inconclusive'))
);
ALTER TABLE history ADD COLUMN studyOutcome TEXT CHECK (
  studyOutcome IS NULL OR
  (status = 'closed' AND studyOutcome IN ('achieved','partial','failed','inconclusive'))
);
