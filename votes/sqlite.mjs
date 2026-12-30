import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

export function localDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  const migrations = new URL('./migrations/', import.meta.url);
  for (const file of readdirSync(migrations).filter((name) => name.endsWith('.sql')).sort())
    sqlite.exec(readFileSync(new URL(file, migrations), 'utf8'));
  const DB = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return {
        bind(...params) {
          const bindings = Object.fromEntries(params.map((v, i) => ['?' + (i + 1), v]));
          return {
            first: () => stmt.get(bindings),
            run: () => ({ success: stmt.run(bindings).changes === 1 }),
          };
        },
      };
    },
  };
  return { sqlite, DB };
}
