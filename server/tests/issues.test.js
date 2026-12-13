const test = require('node:test');
const assert = require('node:assert');
const { analyze, healthScore } = require('../src/services/analyzer');
const { parseFile } = require('../src/services/parser');

const f = (path, content) => ({ path, content });
const rules = (r) => r.issues.map((i) => i.rule);

test('syntax error is reported with a line number', () => {
  const r = analyze([f('a.js', 'const a = 1;\nconst b = ;\n')]);
  const i = r.issues.find((x) => x.rule === 'syntax');
  assert.ok(i, 'syntax issue expected');
  assert.strictEqual(i.line, 2);
  assert.strictEqual(i.severity, 'error');
});

test('undefined variables, unused imports and unused variables are found on the right lines', () => {
  const code = `import { a, b } from './x';\nexport function f() {\n  const unused = 1;\n  return a + missing;\n}\n`;
  const r = analyze([f('m.js', code), f('x.js', 'export const a = 1; export const b = 2;')]);
  const mine = r.issues.filter((i) => i.file === 'm.js');
  assert.ok(mine.find((i) => i.rule === 'unused-import' && i.line === 1 && /"b"/.test(i.title)));
  assert.ok(mine.find((i) => i.rule === 'unused-var' && i.line === 3));
  assert.ok(mine.find((i) => i.rule === 'no-undef' && i.line === 4 && /missing/.test(i.title)));
});

test('known globals and JSX tags are not reported as undefined', () => {
  const r = parseFile(`export const A = () => <div>{JSON.stringify(Math.max(1, 2))}{window.name}</div>;`);
  assert.deepStrictEqual(r.findings.filter((x) => x.rule === 'no-undef'), []);
});

test('loose equality, var, eval, empty catch and console.log are flagged', () => {
  const r = analyze([f('s.js', `var a = 1;\nif (a == 2) {}\neval('1');\ntry { a } catch (e) {}\nconsole.log(a);\n`)]);
  for (const rule of ['no-var', 'eqeqeq', 'no-eval', 'empty-catch', 'no-console']) assert.ok(rules(r).includes(rule), rule);
});

test('missing local import becomes an error on the import line when several files are provided', () => {
  const r = analyze([f('a.js', `import x from './nope';\nexport default x;`), f('b.js', 'export const b = 1;')]);
  const i = r.issues.find((x) => x.rule === 'unresolved-import');
  assert.strictEqual(i.line, 1);
  assert.strictEqual(i.severity, 'error');
});

test('with a single pasted file, unresolved local imports are only a tip', () => {
  const r = analyze([f('a.js', `import x from './mailer';\nexport default x;`)]);
  assert.ok(!r.issues.some((x) => x.rule === 'unresolved-import'));
  const i = r.issues.find((x) => x.rule === 'unchecked-import');
  assert.strictEqual(i.severity, 'info');
  assert.strictEqual(i.line, 1);
});

test('circular dependency issue points at the import line that closes the loop', () => {
  const r = analyze([f('a.js', `// c\nimport './b';`), f('b.js', `import './a';`)]);
  const a = r.issues.find((x) => x.rule === 'circular-dependency' && x.file === 'a.js');
  assert.strictEqual(a.line, 2);
  assert.strictEqual(r.cycles.length, 1);
});

test('complexity is reported per function with its name and line', () => {
  const body = Array.from({ length: 16 }, (_, i) => `if (x === ${i}) y++;`).join('\n');
  const r = analyze([f('c.js', `function big(x) {\n let y = 0;\n${body}\n return y;\n}\nfunction small() { return 1; }`)]);
  const i = r.issues.find((x) => x.rule === 'complexity');
  assert.ok(i && /big/.test(i.title) && i.line === 1);
  assert.ok(!r.issues.some((x) => x.rule === 'complexity' && /small/.test(x.title)));
});

test('health score is 100 when clean, lower with errors, and never negative', () => {
  assert.strictEqual(healthScore({ error: 0, warning: 0, info: 0 }, 0, 5), 100);
  assert.ok(healthScore({ error: 2, warning: 1, info: 0 }, 1, 4) < 100);
  assert.strictEqual(healthScore({ error: 500, warning: 0, info: 0 }, 9, 1), 0);
});

test('issues are sorted errors first', () => {
  const r = analyze([f('a.js', `var q = 1;\nconst z = ;\n`)]);
  assert.strictEqual(r.issues[0].severity, 'error');
});

test('a file that cannot be parsed never scores as healthy', () => {
  const r = analyze([f('broken.js', 'function g(n) {\n  if (n === 1 {\n    return 1;\n  }\n}')]);
  assert.ok(r.summary.healthScore <= 49, `score was ${r.summary.healthScore}`);
  assert.strictEqual(healthScore({ error: 1, warning: 0, info: 0 }, 0, 1, 1) <= 49, true);
});
