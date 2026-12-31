// Register accepted metrics from built releases; synthetic editions never collect data.
export function histogramsFor(editions) {
  return [...new Set(editions.filter((pack) => pack && !pack.synthetic && typeof pack.revision === 'string').map((pack) => pack.revision))]
    .map((edition) => ({ lab: 'writer-detector', metric: 'score', edition, min: 0, max: 12 }));
}
