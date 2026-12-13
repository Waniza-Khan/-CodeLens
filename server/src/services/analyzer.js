const config = require('../config');
const { parseFile } = require('./parser');
const { buildGraph, reverse, findCycles } = require('./graph');

const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 };

/**
 * Full analysis pipeline for a list of { path, content } files.
 * Everything here is static analysis performed by CodeLens itself (no AI involved).
 * Every issue carries a file, a line and a plain-language explanation.
 */
function analyze(files) {
  const parsed = files.map((f) => ({ path: f.path, ...parseFile(f.content) }));
  const { adj, edgeKinds, edgeLines, unresolved } = buildGraph(parsed);
  const rev = reverse(adj);
  const cycles = findCycles(adj);
  const inCycle = new Set(cycles.flat());
  const t = config.thresholds;
  const issues = [];
  let seq = 0;
  const addIssue = (file, i) => issues.push({ id: `i${seq++}`, file, ...i });

  const nodes = parsed.map((p) => {
    const fanIn = rev.get(p.path).size;
    const fanOut = adj.get(p.path).size;
    const flags = [];
    if (fanIn > t.fanIn) flags.push('high-fan-in');
    if (fanOut > t.fanOut) flags.push('high-fan-out');
    if (p.loc > t.loc) flags.push('large-file');
    if (p.complexity > t.complexity) flags.push('high-complexity');
    if (inCycle.has(p.path)) flags.push('circular');

    // 1. line-level findings from the parser (syntax, undefined, unused, ...)
    for (const f of p.findings) addIssue(p.path, { ...f, category: 'code' });

    // 2. relative imports that point to files that are not in the project
    //    With a single file (pasted code) the other files are simply not available, so that is a tip, not an error.
    for (const u of unresolved.get(p.path)) {
      if (files.length === 1) {
        addIssue(p.path, {
          line: u.line, column: 1, severity: 'info', rule: 'unchecked-import', category: 'dependency',
          title: `Cannot check "${u.specifier}"`,
          message: 'Only this one file was provided, so CodeLens cannot see the file this import points to.',
          fix: 'Upload the whole project as a ZIP to check imports between files.'
        });
        continue;
      }
      addIssue(p.path, {
        line: u.line, column: 1, severity: 'error', rule: 'unresolved-import', category: 'dependency',
        title: `Cannot find "${u.specifier}"`,
        message: 'This import points to a file that is not in the project, so the app will fail to load it.',
        fix: 'Check the file name and path, or add the missing file.'
      });
    }

    // 3. complexity per function, so the user sees WHICH function is the problem
    for (const fn of p.functions) {
      if (fn.complexity > t.complexity) {
        addIssue(p.path, {
          line: fn.line, column: 1, severity: 'warning', rule: 'complexity', category: 'structure',
          title: `Function "${fn.name}" is too complex`,
          message: `It has ${fn.complexity} independent decision paths (limit ${t.complexity}). That is hard to read and needs many tests.`,
          fix: 'Split it into smaller functions, or replace long if/else chains with a lookup table.'
        });
      }
    }

    // 4. file-level structure flags
    if (flags.includes('large-file')) {
      addIssue(p.path, { line: 1, column: 1, severity: 'info', rule: 'large-file', category: 'structure',
        title: 'Large file', message: `${p.loc} lines of code (limit ${t.loc}).`, fix: 'Split the file by responsibility.' });
    }
    if (flags.includes('high-fan-in')) {
      addIssue(p.path, { line: 1, column: 1, severity: 'info', rule: 'high-fan-in', category: 'dependency',
        title: 'Many files depend on this file', message: `${fanIn} files import it, so a change here can break many places.`, fix: 'Keep its public API small and stable, and test it well.' });
    }
    if (flags.includes('high-fan-out')) {
      addIssue(p.path, { line: 1, column: 1, severity: 'warning', rule: 'high-fan-out', category: 'dependency',
        title: 'This file depends on many files', message: `It imports ${fanOut} project files, which means tight coupling.`, fix: 'Move shared logic into a smaller module, or group related imports.' });
    }

    return {
      path: p.path, loc: p.loc, complexity: p.complexity, fanIn, fanOut, flags,
      parseError: p.parseError,
      unresolvedImports: unresolved.get(p.path).map((u) => u.specifier),
      functions: p.functions.map((f) => ({ name: f.name, line: f.line, endLine: f.endLine, complexity: f.complexity }))
    };
  });

  // 5. circular dependencies: point at the exact import line that closes the loop
  cycles.forEach((cycle, idx) => {
    const members = new Set(cycle);
    for (const file of cycle) {
      for (const target of adj.get(file)) {
        if (!members.has(target)) continue;
        addIssue(file, {
          line: edgeLines.get(`${file}->${target}`) || 1, column: 1, severity: 'error', rule: 'circular-dependency', category: 'dependency',
          title: 'Circular dependency',
          message: `${file} imports ${target}, and ${target} leads back here (cycle of ${cycle.length} files: ${cycle.join(' → ')}).`,
          fix: 'Move the shared code into a third file that both can import.',
          cycle: idx
        });
      }
    }
  });

  issues.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.file.localeCompare(b.file) || a.line - b.line);

  const edges = [];
  for (const [from, tos] of adj) {
    for (const to of tos) edges.push({ source: from, target: to, kind: edgeKinds.get(`${from}->${to}`) || 'import', line: edgeLines.get(`${from}->${to}`) || 1 });
  }

  const counts = { error: 0, warning: 0, info: 0 };
  issues.forEach((i) => { counts[i.severity]++; });

  const summary = {
    files: nodes.length,
    edges: edges.length,
    totalLoc: nodes.reduce((s, n) => s + n.loc, 0),
    avgComplexity: nodes.length ? +(nodes.reduce((s, n) => s + n.complexity, 0) / nodes.length).toFixed(2) : 0,
    cycleCount: cycles.length,
    flaggedFiles: nodes.filter((n) => n.flags.length).length,
    parseErrors: nodes.filter((n) => n.parseError).length,
    issueCounts: counts,
    healthScore: healthScore(counts, cycles.length, nodes.length, nodes.filter((n) => n.parseError).length),
    thresholds: t
  };

  return { nodes, edges, cycles, issues, summary };
}

/** 100 = no findings. Errors cost most; the penalty is softened for bigger projects, except unreadable files. */
function healthScore(counts, cycleCount, fileCount, unreadableFiles = 0) {
  const raw = counts.error * 8 + counts.warning * 3 + Math.min(counts.info, 20) * 0.5 + cycleCount * 4;
  const size = Math.max(1, Math.sqrt(fileCount));
  // A file that cannot even be parsed is a serious problem on its own, so it is not softened by project size.
  const score = Math.max(0, Math.round(100 - raw / size - unreadableFiles * 12));
  // Code that cannot be read (syntax error) cannot run, so it must never be labelled "Healthy".
  return unreadableFiles > 0 ? Math.min(score, 49) : score;
}

module.exports = { analyze, healthScore };
