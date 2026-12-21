-- Solo labs can begin right away. Joint protocols require two different users.
ALTER TABLE studies ADD COLUMN joint INTEGER NOT NULL DEFAULT 0 CHECK (joint IN (0, 1));
ALTER TABLE history ADD COLUMN joint INTEGER NOT NULL DEFAULT 0 CHECK (joint IN (0, 1));
ALTER TABLE entries ADD COLUMN revision INTEGER CHECK (revision > 0);
-- Earlier demo data predates revision tracking. Leave it unassigned.
