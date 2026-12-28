-- One total per article and UTC day. Nothing about the visitor.
CREATE TABLE views (
  day TEXT NOT NULL,
  article TEXT NOT NULL,
  views INTEGER NOT NULL,
  PRIMARY KEY (day, article)
) WITHOUT ROWID;
