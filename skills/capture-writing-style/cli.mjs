import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { capture, write } from './capture.mjs';
import { prepare, freeze, read } from './prepare.mjs';
process.umask(0o077);
const [op, file, out, ...args] = process.argv.slice(2);
const text = (path) => readFileSync(path, 'utf8');
if (['capture', 'prepare', 'write'].includes(op)) {
  mkdirSync(out, { recursive: true });
  const rules = join(out, 'rules.json');
  const c = capture(
    read(file),
    dirname(file),
    existsSync(rules) ? read(rules) : [],
  );
  freeze(join(out, 'profile.json'), c.profiles);
  freeze(join(out, 'index.json'), c.index);
  freeze(join(out, 'capture.json'), {
    manifest: c.manifest,
    training: c.docs.filter((d) => d.split === 'train'),
  });
  writeFileSync(
    join(out, 'profile.md'),
    c.profiles
      .map((p) =>
        [
          '# ' + p.authorId,
          ...p.warnings,
          ...p.rules.map(
            (r) =>
              '## ' +
              r.register +
              ' · ' +
              r.label +
              '\n\n' +
              r.trigger +
              ', ' +
              r.action +
              '\n\n' +
              r.supporting +
              '/' +
              r.eligible +
              ' documents. Evidence ' +
              r.support.join(', ') +
              '. Exceptions ' +
              r.exceptions.join(', ') +
              '\n\n' +
              r.paraphrase,
          ),
        ].join('\n\n'),
      )
      .join('\n\n'),
  );
  if (op === 'prepare') {
    const { pack, quality } = prepare(c, out, args[0] ? read(args[0]) : {});
    for (const [name, value] of Object.entries({ private: pack, quality }))
      writeFileSync(join(out, name + '.json'), JSON.stringify(value, null, 2));
    console.log({
      complete: quality.complete,
      accepted: quality.accepted,
      pending: quality.pending.length,
      summary: quality.summary,
    });
  }
  if (op === 'write') {
    const [author, brief, draft] = args;
    const value = write(c, author, text(brief), draft && text(draft));
    if (!draft) freeze(join(out, 'request.json'), value);
    else {
      freeze(join(out, 'provenance.json'), value.provenance);
      writeFileSync(join(out, 'draft.md'), value.draft, { flag: 'wx' });
    }
  }
} else if (op === 'publish') {
  const { publish, Registry } = await import('./prepare.mjs');
  const approval = read(args[0]);
  const pack = publish(read(file), approval);
  const registryPath = join(dirname(file), 'registry.json');
  const registry = existsSync(registryPath)
    ? Registry.parse(read(registryPath))
    : {};
  for (const item of pack.items) {
    const prior = registry[item.excerptId] ?? [];
    if (!prior.includes(pack.revision)) prior.push(pack.revision);
    registry[item.excerptId] = prior;
  }
  freeze(join(dirname(file), 'approval-' + pack.revision + '.json'), approval);
  freeze(out, pack);
  writeFileSync(registryPath, JSON.stringify(registry, null, 2));
} else if (op === 'compare') {
  const { compare } = await import('./study.mjs');
  freeze(out, compare(read(file), args.map(read)));
} else if (op === 'prefer') {
  const { prefer, report } = await import('./study.mjs');
  const { createInterface } = await import('node:readline/promises');
  const io = createInterface({ input: process.stdin, output: process.stdout });
  const pack = read(file);
  try {
    const rows = await prefer(
      null,
      pack,
      args[0],
      args[1],
      async ({ reference, A, B }) => {
        console.log(
          ['Reference', reference, 'A', ...A, 'B', ...B].join('\n\n'),
        );
        let choice;
        while (!['A', 'B', 'tie'].includes(choice))
          choice = await io.question(
            'Which sounds more like the reference? A, B or tie? ',
          );
        const answer = { choice };
        for (const key of ['reason', 'editingEffort', 'exclusion']) {
          const value = (await io.question(key + ' (optional) ')).trim();
          if (value) answer[key] = value;
        }
        return answer;
      },
    );
    freeze(out, rows);
    console.log(report(rows, pack));
  } finally {
    io.close();
  }
} else throw Error('Use capture, write, prepare, publish, prefer or compare');
