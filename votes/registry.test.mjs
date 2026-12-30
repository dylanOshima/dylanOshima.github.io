import { test } from 'node:test';
import { deepStrictEqual } from 'node:assert';
import { histogramsFor } from './registry.mjs';

test('registers only nonsynthetic built revisions', () => {
  deepStrictEqual(histogramsFor([{ revision: 'abc', synthetic: false }, { revision: 'practice', synthetic: true }, null, { revision: 'def' }]), [
    { lab: 'writer-detector', metric: 'score', edition: 'abc', min: 0, max: 12 },
    { lab: 'writer-detector', metric: 'score', edition: 'def', min: 0, max: 12 },
  ]);
});
