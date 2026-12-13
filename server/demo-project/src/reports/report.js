export function report(rows) {
  const lines = rows.map((r) => r.name + ': ' + r.total;
  return lines.join('\n');
}
