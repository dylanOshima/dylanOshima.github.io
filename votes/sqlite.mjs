import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function localDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('./migrations/0001_votes.sql', import.meta.url), 'utf8'));
  const DB = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return {
        bind(...params) {
          return { first: () => stmt.get(Object.fromEntries(params.map((v, i) => ['?' + (i + 1), v]))) };
        },
      };
    },
  };
  return { sqlite, DB };
}
