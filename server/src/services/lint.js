const { Linter } = require('eslint');
const react = require('eslint-plugin-react');
const hooks = require('eslint-plugin-react-hooks');

const linter = new Linter();
for (const [name, rule] of Object.entries(react.rules)) linter.defineRule(`react/${name}`, rule);
for (const [name, rule] of Object.entries(hooks.rules)) linter.defineRule(`react-hooks/${name}`, rule);

// Only rules that parser.js does not already check. 2 = error, 1 = warning
const rules = {
  'array-callback-return': 2,
  'no-cond-assign': [2, 'always'],
  'no-const-assign': 2,
  'no-dupe-keys': 2,
  'no-dupe-args': 2,
  'no-dupe-else-if': 2,
  'no-unreachable': 1,
  'no-unused-expressions': 1,
  'no-self-assign': 1,
  'no-self-compare': 1,
  'no-unsafe-optional-chaining': 2,
  'use-isnan': 2,
  'valid-typeof': 2,
  'for-direction': 2,
  'getter-return': 2,
  'no-unmodified-loop-condition': 1,
  'react/jsx-key': 1,
  'react/no-direct-mutation-state': 2,
  'react-hooks/rules-of-hooks': 2,
  'react-hooks/exhaustive-deps': 1
};

function lint(code) {
  return linter.verify(code, {
    parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
    settings: { react: { version: '18.3' } },
    rules
  })
    .filter((m) => m.ruleId) // syntax errors already come from Babel
    .map((m) => ({
      line: m.line, column: m.column,
      severity: m.severity === 2 ? 'error' : 'warning',
      rule: m.ruleId, title: m.ruleId, message: m.message, fix: ''
    }));
}

module.exports = { lint };
