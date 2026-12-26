-- Times are milliseconds since 1970, UTC.
CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL, -- see Status in src/store.ts
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  note TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  claimed_at INTEGER -- last time an approval started
);

CREATE INDEX requests_by_status ON requests (status, start_at);
CREATE INDEX requests_by_ip ON requests (ip_hash, created_at);
