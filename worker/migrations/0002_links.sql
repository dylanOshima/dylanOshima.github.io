-- Private links. Only adds, so the version before it keeps working.
CREATE TABLE links (
  id TEXT PRIMARY KEY, -- short, for the owner's commands
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  weekdays TEXT NOT NULL, -- such as 1,3 (0 is Sunday)
  day_start TEXT NOT NULL, -- such as 17:00
  day_end TEXT NOT NULL,
  max_bookings INTEGER, -- NULL is no limit
  last_day TEXT, -- such as 2027-03-31; NULL is no limit
  enabled INTEGER NOT NULL DEFAULT 1,
  past_bookings INTEGER NOT NULL DEFAULT 0, -- approved requests the clean-up has since deleted
  created_at INTEGER NOT NULL
);

-- NULL in both for a public request. Copied, so later changes to the link do not reach old requests.
ALTER TABLE requests ADD COLUMN link_id TEXT;
ALTER TABLE requests ADD COLUMN title TEXT;

CREATE INDEX requests_by_link ON requests (link_id, status);
