const path = require('path');

const EXTS = ['.js', '.jsx', '.mjs', '.cjs'];

/** Resolve a relative specifier to a project file path, or null (external / unresolved). */
function resolveImport(fromFile, specifier, fileSet) {
  if (!specifier.startsWith('.')) return null; // external packages and aliases are not nodes
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
  const candidates = [base];
  for (const e of EXTS) candidates.push(base + e);
  for (const e of EXTS) candidates.push(path.posix.join(base, 'index' + e));
  return candidates.find((c) => fileSet.has(c)) || null;
}

/** Build adjacency: file -> Set(files it depends on). */
function buildGraph(parsedFiles) {
  const fileSet = new Set(parsedFiles.map((f) => f.path));
  const adj = new Map();
  const edgeKinds = new Map();
  const edgeLines = new Map();
  const unresolved = new Map();

  for (const f of parsedFiles) {
    adj.set(f.path, new Set());
    unresolved.set(f.path, []);
  }
  for (const f of parsedFiles) {
    for (const imp of f.imports) {
      const target = resolveImport(f.path, imp.specifier, fileSet);
      if (target && target !== f.path) {
        adj.get(f.path).add(target);
        const key = `${f.path}->${target}`;
        edgeKinds.set(key, imp.kind);
        if (!edgeLines.has(key)) edgeLines.set(key, imp.line || 1);
      } else if (!target && imp.specifier.startsWith('.')) {
        unresolved.get(f.path).push({ specifier: imp.specifier, line: imp.line || 1 });
      }
    }
  }
  return { adj, edgeKinds, edgeLines, unresolved };
}

/** Reverse adjacency: file -> Set(files that import it). */
function reverse(adj) {
  const rev = new Map();
  for (const k of adj.keys()) rev.set(k, new Set());
  for (const [from, tos] of adj) for (const to of tos) rev.get(to).add(from);
  return rev;
}

/** Tarjan's strongly connected components; SCCs of size > 1 are circular dependencies. */
function findCycles(adj) {
  let index = 0;
  const stack = [];
  const onStack = new Set();
  const idx = new Map();
  const low = new Map();
  const cycles = [];

  function strong(v) {
    // iterative to avoid stack overflow on large graphs
    const work = [{ v, it: adj.get(v)[Symbol.iterator](), started: false }];
    while (work.length) {
      const frame = work[work.length - 1];
      if (!frame.started) {
        idx.set(frame.v, index); low.set(frame.v, index); index++;
        stack.push(frame.v); onStack.add(frame.v);
        frame.started = true;
      }
      const next = frame.it.next();
      if (!next.done) {
        const w = next.value;
        if (!idx.has(w)) {
          work.push({ v: w, it: adj.get(w)[Symbol.iterator](), started: false });
        } else if (onStack.has(w)) {
          low.set(frame.v, Math.min(low.get(frame.v), idx.get(w)));
        }
      } else {
        work.pop();
        if (work.length) {
          const parent = work[work.length - 1].v;
          low.set(parent, Math.min(low.get(parent), low.get(frame.v)));
        }
        if (low.get(frame.v) === idx.get(frame.v)) {
          const comp = [];
          let w;
          do { w = stack.pop(); onStack.delete(w); comp.push(w); } while (w !== frame.v);
          if (comp.length > 1) cycles.push(comp.sort());
        }
      }
    }
  }

  for (const v of adj.keys()) if (!idx.has(v)) strong(v);
  return cycles;
}

/** Direct and indirect dependents of a file (breadth-first over reverse edges). */
function impactOf(file, adj) {
  const rev = reverse(adj);
  if (!rev.has(file)) return null;
  const direct = [...rev.get(file)].sort();
  const depth = new Map(direct.map((d) => [d, 1]));
  const queue = [...direct];
  while (queue.length) {
    const cur = queue.shift();
    for (const parent of rev.get(cur)) {
      if (parent !== file && !depth.has(parent)) {
        depth.set(parent, depth.get(cur) + 1);
        queue.push(parent);
      }
    }
  }
  const indirect = [...depth.entries()].filter(([, d]) => d > 1).map(([f]) => f).sort();
  return { file, direct, indirect, total: depth.size, maxDepth: Math.max(0, ...depth.values()) };
}

module.exports = { resolveImport, buildGraph, reverse, findCycles, impactOf };
