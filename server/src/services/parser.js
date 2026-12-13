const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const globals = require('globals');
const { lint } = require('./lint');

const KNOWN_GLOBALS = new Set([
  ...Object.keys(globals.builtin),
  ...Object.keys(globals.browser),
  ...Object.keys(globals.node),
  ...Object.keys(globals.es2021),
  'require', 'module', 'exports', '__dirname', '__filename', 'process', 'console', 'undefined', 'globalThis', 'arguments'
]);

const BABEL_PLUGINS = ['jsx', 'classProperties', 'dynamicImport', 'optionalChaining', 'nullishCoalescingOperator', 'objectRestSpread', 'exportDefaultFrom'];

/**
 * Parses one JavaScript/JSX file into an AST (never executes it).
 * Returns imports, per-function complexity, LOC and line-level findings.
 *
 * finding = { line, column, severity: 'error'|'warning'|'info', rule, title, message, fix }
 */
function parseFile(content) {
  const result = {
    imports: [],
    complexity: 1,
    loc: countLoc(content),
    functions: [],
    findings: [],
    parseError: null
  };

  let ast;
  try {
    ast = parser.parse(content, {
      sourceType: 'unambiguous',
      allowReturnOutsideFunction: true,
      allowImportExportEverywhere: true,
      errorRecovery: true,
      plugins: BABEL_PLUGINS
    });
  } catch (e) {
    const loc = e.loc || { line: 1, column: 0 };
    result.parseError = cleanMessage(e.message);
    result.findings.push(syntaxFinding(loc, e.message, true));
    return result;
  }

  for (const err of ast.errors || []) {
    const f = syntaxFinding(err.loc || { line: 1, column: 0 }, err.message);
    result.findings.push(f);
  }
  if (result.findings.length) result.parseError = result.findings[0].message;

  const fnCounters = new Map(); // function node -> { name, line, endLine, complexity }
  let fileComplexity = 1;
  const add = (spec, kind, node) => {
    if (typeof spec === 'string' && spec.length) {
      result.imports.push({ specifier: spec, kind, line: node.loc ? node.loc.start.line : 1 });
    }
  };
  const bump = (path) => {
    fileComplexity++;
    const fn = path.getFunctionParent();
    if (fn && fnCounters.has(fn.node)) fnCounters.get(fn.node).complexity++;
  };
  const finding = (node, severity, rule, title, message, fix) => {
    const loc = (node && node.loc && node.loc.start) || { line: 1, column: 0 };
    result.findings.push({ line: loc.line, column: loc.column + 1, severity, rule, title, message, fix: fix || '' });
  };

  try {
    traverse(ast, {
      Function: {
        enter(p) {
          const n = p.node;
          const name = (n.id && n.id.name) ||
            (p.parent.type === 'VariableDeclarator' && p.parent.id.name) ||
            (p.parent.type === 'ObjectProperty' && p.parent.key && (p.parent.key.name || p.parent.key.value)) ||
            (p.parent.type === 'ClassMethod' && p.parent.key && p.parent.key.name) ||
            (n.key && n.key.name) || 'anonymous';
          fnCounters.set(n, {
            name: String(name),
            line: n.loc.start.line,
            endLine: n.loc.end.line,
            complexity: 1
          });
        }
      },
      ImportDeclaration(p) {
        add(p.node.source.value, 'import', p.node);
        for (const s of p.node.specifiers) {
          const local = s.local.name;
          if (local === 'React') continue;
          const b = p.scope.getBinding(local);
          if (b && !b.referenced) {
            finding(s, 'warning', 'unused-import', `Unused import "${local}"`,
              `"${local}" is imported but never used in this file.`, 'Remove the import to keep dependencies clean.');
          }
        }
      },
      ExportNamedDeclaration(p) { if (p.node.source) add(p.node.source.value, 'export-from', p.node); },
      ExportAllDeclaration(p) { add(p.node.source.value, 'export-from', p.node); },
      CallExpression(p) {
        const { callee, arguments: args } = p.node;
        const first = args[0];
        const isStringArg = first && (first.type === 'StringLiteral' ||
          (first.type === 'TemplateLiteral' && first.expressions.length === 0));
        const value = first && (first.type === 'StringLiteral' ? first.value : first.quasis && first.quasis[0].value.cooked);

        if (callee.type === 'Identifier' && callee.name === 'require' && isStringArg) add(value, 'require', p.node);
        if (callee.type === 'Import' && isStringArg) add(value, 'dynamic', p.node);

        if (callee.type === 'Identifier' && callee.name === 'eval') {
          finding(p.node, 'error', 'no-eval', 'Use of eval()',
            'eval() runs arbitrary text as code, which is a security and performance risk.', 'Replace eval with a safe parser or a lookup table.');
        }
        if (callee.type === 'MemberExpression' && callee.object.name === 'console' && callee.property.name === 'log') {
          finding(p.node, 'info', 'no-console', 'console.log left in code',
            'Debug output is usually not wanted in finished code.', 'Remove it or use a proper logger.');
        }
      },
      JSXAttribute(p) {
        const { name, value } = p.node;
        const e = value && value.expression;
        if (/^on[A-Z]/.test(String(name.name)) && e && e.type === 'CallExpression' && /^set[A-Z]/.test(e.callee.name || '') && p.scope.hasBinding(e.callee.name)) {
          finding(e, 'error', 'no-setstate-in-render', 'State setter called during render',
            'This runs on every render instead of on the event, which can loop forever.', 'Wrap it in a function: () => ...');
        }
      },
      DebuggerStatement(p) {
        finding(p.node, 'warning', 'no-debugger', 'debugger statement', 'A debugger statement pauses execution in developer tools.', 'Remove it before sharing the code.');
      },
      VariableDeclaration(p) {
        if (p.node.kind === 'var') {
          finding(p.node, 'info', 'no-var', 'Use let or const instead of var',
            '"var" is function-scoped and can cause surprising bugs.', 'Use const, or let if the value changes.');
        }
      },
      BinaryExpression(p) {
        if (p.node.operator === '==' || p.node.operator === '!=') {
          finding(p.node, 'warning', 'eqeqeq', `Loose comparison "${p.node.operator}"`,
            'Loose equality converts types silently, so "5" == 5 is true.', `Use "${p.node.operator}=" instead.`);
        }
      },
      CatchClause(p) {
        bump(p);
        if (!p.node.body.body.length) {
          finding(p.node, 'warning', 'empty-catch', 'Empty catch block',
            'Errors are caught and silently ignored, which hides bugs.', 'Log the error or handle it.');
        }
      },
      ReferencedIdentifier(p) {
        const name = p.node.name;
        if (p.isJSXIdentifier() && /^[a-z]/.test(name)) return; // <div>
        if (!p.scope.hasBinding(name) && !KNOWN_GLOBALS.has(name)) {
          finding(p.node, 'error', 'no-undef', `"${name}" is not defined`,
            `"${name}" is used here but never declared or imported, so it will throw a ReferenceError at runtime.`,
            `Declare or import "${name}", or fix the spelling.`);
        }
      },
      'VariableDeclarator'(p) {
        if (p.node.id.type !== 'Identifier') return;
        const parentDecl = p.parentPath;
        if (parentDecl.parentPath && parentDecl.parentPath.isExportNamedDeclaration()) return;
        const b = p.scope.getBinding(p.node.id.name);
        if (b && !b.referenced && !b.constantViolations.length) {
          finding(p.node.id, 'warning', 'unused-var', `"${p.node.id.name}" is assigned but never used`,
            'This variable is declared and never read.', 'Remove it, or use it.');
        }
      },
      // --- cyclomatic complexity decision points ---
      IfStatement(p) { bump(p); },
      ForStatement(p) { bump(p); },
      ForInStatement(p) { bump(p); },
      ForOfStatement(p) { bump(p); },
      WhileStatement(p) { bump(p); },
      DoWhileStatement(p) { bump(p); },
      ConditionalExpression(p) { bump(p); },
      SwitchCase(p) { if (p.node.test) bump(p); },
      LogicalExpression(p) { if (['&&', '||', '??'].includes(p.node.operator)) bump(p); }
    });
  } catch (e) {
    // Traversal problems must never crash an analysis
    result.findings.push({ line: 1, column: 1, severity: 'info', rule: 'analysis', title: 'Partial analysis', message: `Some checks were skipped: ${e.message}`, fix: '' });
  }

  result.findings.push(...lint(content));

  result.complexity = fileComplexity;
  result.functions = [...fnCounters.values()];
  return result;
}

function syntaxFinding(loc, message, fatal = false) {
  return {
    line: loc.line || 1,
    column: (loc.column || 0) + 1,
    severity: 'error',
    rule: 'syntax',
    title: 'Syntax error',
    message: cleanMessage(message),
    fix: 'Fix the syntax on this line. Check brackets, quotes and commas just before it.' + (fatal ? ' Other checks for this file run once it can be read.' : '')
  };
}

function cleanMessage(m) {
  return String(m).replace(/\s*\(\d+:\d+\)\s*$/, '');
}

function countLoc(content) {
  let inBlock = false;
  let count = 0;
  for (const raw of content.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) continue;
    if (inBlock) {
      const end = line.indexOf('*/');
      if (end === -1) continue;
      inBlock = false;
      line = line.slice(end + 2).trim();
      if (!line) continue;
    }
    if (line.startsWith('//')) continue;
    if (line.startsWith('/*')) {
      if (!line.includes('*/')) { inBlock = true; continue; }
      if (line.slice(line.indexOf('*/') + 2).trim() === '') continue;
    }
    count++;
  }
  return count;
}

module.exports = { parseFile, countLoc };
