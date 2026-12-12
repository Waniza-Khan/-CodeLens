/** Direct and indirect dependents of a file (breadth-first over reverse edges). Works for saved and unsaved projects. */
export function impactOf(file, edges, nodes) {
  if (!nodes.some((n) => n.path === file)) return null;
  const rev = new Map(nodes.map((n) => [n.path, []]));
  edges.forEach((e) => rev.get(e.target).push(e.source));
  const depth = new Map();
  const queue = [];
  rev.get(file).forEach((p) => { if (p !== file && !depth.has(p)) { depth.set(p, 1); queue.push(p); } });
  while (queue.length) {
    const cur = queue.shift();
    for (const parent of rev.get(cur)) {
      if (parent !== file && !depth.has(parent)) { depth.set(parent, depth.get(cur) + 1); queue.push(parent); }
    }
  }
  const direct = [...depth].filter(([, d]) => d === 1).map(([p]) => p).sort();
  const indirect = [...depth].filter(([, d]) => d > 1).map(([p]) => p).sort();
  return { file, direct, indirect, total: depth.size, note: 'Static estimate: runtime and computed imports cannot be detected.' };
}
