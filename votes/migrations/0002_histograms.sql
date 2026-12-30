CREATE TABLE histograms (
  lab TEXT NOT NULL CHECK (length(lab) > 0),
  metric TEXT NOT NULL CHECK (length(metric) > 0),
  edition TEXT NOT NULL CHECK (length(edition) > 0),
  value INTEGER NOT NULL CHECK (value BETWEEN 0 AND 99),
  total INTEGER NOT NULL CHECK (total > 0),
  PRIMARY KEY (lab, metric, edition, value)
) STRICT, WITHOUT ROWID;
