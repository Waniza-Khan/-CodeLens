/** Line diff (longest common subsequence) so the suggestion can be shown beside the original with changes marked. */
export function diffLines(a, b) {
  const x = a.split('\n');
  const y = b.split('\n');
  const n = x.length, m = y.length;
  if (n * m > 250000) return { left: x.map((t) => ({ t, k: 'same' })), right: y.map((t) => ({ t, k: 'same' })) };
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  }
  const left = [], right = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { left.push({ t: x[i], k: 'same' }); right.push({ t: y[j], k: 'same' }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { left.push({ t: x[i++], k: 'removed' }); right.push({ t: '', k: 'pad' }); }
    else { left.push({ t: '', k: 'pad' }); right.push({ t: y[j++], k: 'added' }); }
  }
  while (i < n) { left.push({ t: x[i++], k: 'removed' }); right.push({ t: '', k: 'pad' }); }
  while (j < m) { left.push({ t: '', k: 'pad' }); right.push({ t: y[j++], k: 'added' }); }
  return { left, right };
}
