// Register one entry per published lab, metric and edition (URL-safe strings).
// Example: { lab: 'demo', metric: 'score', edition: 'v1', min: 2, max: 10 }
// POST /api/labs/demo/score?edition=v1 accepts inclusive decimal integers.
// Bounds default to 0 and 99. Remove retired editions to reject stale tabs.
export const histograms = [];
