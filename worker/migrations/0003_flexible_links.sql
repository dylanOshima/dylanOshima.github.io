-- Existing links keep the exact length their creator selected.
ALTER TABLE links ADD COLUMN flexible INTEGER NOT NULL DEFAULT 0 CHECK (flexible IN (0, 1));
