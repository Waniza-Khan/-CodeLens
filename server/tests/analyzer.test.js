const test = require('node:test');
const assert = require('node:assert');
const { analyze } = require('../src/services/analyzer');
const { impactOf, resolveImport } = require('../src/services/graph');
const { parseFile, countLoc } = require('../src/services/parser');
const { stripCommonRoot } = require('../src/services/zipService');
const { parseSuggestion } = require('../src/services/aiService');

const f = (path, content) => ({ path, content });

test('extracts import, require, export-from and string dynamic import; ignores externals', () => {
  const r = parseFile(`
    import React from 'react';
    import a from './a';
    const b = require('./b');
    export * from './c';
    const d = () => import('./d');
    const e = require(someVar);
  `);
  const specs = r.imports.map((i) => i.specifier);
  assert.deepStrictEqual(specs.sort(), ['./a', './b', './c', './d', 'react']);
});

test('parses JSX', () => {
  const r = parseFile(`import X from './x'; export const A = () => <div><X /></div>;`);
  assert.strictEqual(r.parseError, null);
  assert.strictEqual(r.imports.length, 1);
});

test('cyclomatic complexity counts decision points', () => {
  const r = parseFile(`function f(a,b){ if(a&&b){ for(;;){} } else if(a||b){ return a?1:2 } switch(a){case 1: break; case 2: break; default: break} try{}catch(e){} }`);
  // 1 + if + && + for + if + || + ?: + 2 cases + catch = 10
  assert.strictEqual(r.complexity, 10);
});

test('LOC ignores blanks and comments', () => {
  assert.strictEqual(countLoc('// c\n\n/* a\n b */\nconst x = 1;\nlet y; // t\n'), 2);
});

test('resolves files, index files and extensions; externals return null', () => {
  const set = new Set(['src/a.js', 'src/utils/index.js', 'src/b.jsx']);
  assert.strictEqual(resolveImport('src/a.js', './utils', set), 'src/utils/index.js');
  assert.strictEqual(resolveImport('src/a.js', './b', set), 'src/b.jsx');
  assert.strictEqual(resolveImport('src/a.js', 'react', set), null);
});

test('detects circular dependencies', () => {
  const r = analyze([
    f('a.js', `import './b'`), f('b.js', `import './c'`), f('c.js', `import './a'`), f('d.js', `import './a'`)
  ]);
  assert.strictEqual(r.cycles.length, 1);
  assert.deepStrictEqual(r.cycles[0], ['a.js', 'b.js', 'c.js']);
  assert.ok(r.nodes.find((n) => n.path === 'a.js').flags.includes('circular'));
  assert.ok(!r.nodes.find((n) => n.path === 'd.js').flags.includes('circular'));
});

test('fan-in and fan-out are calculated', () => {
  const r = analyze([f('a.js', `import './c'; import './b'`), f('b.js', `import './c'`), f('c.js', ``)]);
  const c = r.nodes.find((n) => n.path === 'c.js');
  const a = r.nodes.find((n) => n.path === 'a.js');
  assert.strictEqual(c.fanIn, 2);
  assert.strictEqual(a.fanOut, 2);
});

test('impact analysis lists direct and indirect dependents', () => {
  const r = analyze([f('a.js', `import './b'`), f('b.js', `import './c'`), f('c.js', ``), f('x.js', ``)]);
  const adj = new Map(r.nodes.map((n) => [n.path, new Set()]));
  r.edges.forEach((e) => adj.get(e.source).add(e.target));
  const imp = impactOf('c.js', adj);
  assert.deepStrictEqual(imp.direct, ['b.js']);
  assert.deepStrictEqual(imp.indirect, ['a.js']);
  assert.strictEqual(imp.total, 2);
  assert.strictEqual(impactOf('nope.js', adj), null);
});

test('flags use thresholds; syntax errors do not crash analysis', () => {
  const r = analyze([f('bad.js', `function ( {`), f('ok.js', `export const a = 1;`)]);
  assert.strictEqual(r.nodes.length, 2);
  assert.ok(r.summary.parseErrors >= 1);
});

test('strips a common top-level folder from ZIP paths', () => {
  const out = stripCommonRoot([{ path: 'proj/a.js', content: '' }, { path: 'proj/src/b.js', content: '' }]);
  assert.deepStrictEqual(out.map((x) => x.path), ['a.js', 'src/b.js']);
});

test('AI response parsing handles JSON, fenced JSON and plain text', () => {
  assert.strictEqual(parseSuggestion('{"suggestedCode":"x","explanation":"y"}').suggestedCode, 'x');
  assert.strictEqual(parseSuggestion('```json\n{"suggestedCode":"x","explanation":"y"}\n```').explanation, 'y');
  assert.ok(parseSuggestion('just text').explanation.length > 0);
});
