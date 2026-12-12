/**
 * End-to-end smoke test against a RUNNING server and a real MongoDB.
 * Usage:  1) start MongoDB   2) cd server && npm start   3) npm run smoke
 */
const fs = require('fs');
const path = require('path');
const BASE = process.env.API || 'http://localhost:5000/api';
let failed = 0;
const check = (ok, label, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} ${extra}`); if (!ok) failed++; };

(async () => {
  const health = await (await fetch(`${BASE}/health`)).json();
  check(health.ok && health.db, 'server is up and connected to MongoDB');

  const zip = fs.readFileSync(path.join(__dirname, '..', 'sample', 'demo-project.zip'));
  const form = new FormData();
  form.append('project', new Blob([zip], { type: 'application/zip' }), 'demo-project.zip');
  const up = await fetch(`${BASE}/projects`, { method: 'POST', body: form });
  const created = await up.json();
  check(up.status === 201 && created.id, 'ZIP upload creates a project', created.id || JSON.stringify(created));

  const project = await (await fetch(`${BASE}/projects/${created.id}`)).json();
  check(project.nodes.length === 8, 'saved project has 8 files');
  check(project.cycles.length === 1, 'saved project has 1 circular dependency');
  check(project.issues.some((i) => i.rule === 'circular-dependency'), 'issues were stored');

  const list = await (await fetch(`${BASE}/projects`)).json();
  check(list.some((p) => p._id === created.id), 'project appears in saved list (can be reopened)');

  const file = await (await fetch(`${BASE}/projects/${created.id}/file?path=${encodeURIComponent('src/utils/logger.js')}`)).json();
  check(/console\.log/.test(file.content || ''), 'file source can be read back');

  const impact = await (await fetch(`${BASE}/projects/${created.id}/impact?path=${encodeURIComponent('src/utils/logger.js')}`)).json();
  check(impact.total >= 4, 'impact analysis lists dependents', `total=${impact.total}`);

  const sug = await fetch(`${BASE}/ai/suggest`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: 'var a = 1;\nif (a == 2) {}', filePath: 'x.js', focus: 'all', projectId: created.id })
  });
  const sugJson = await sug.json();
  check(sug.status === 201 && sugJson.suggestedCode, 'AI suggestion works', sug.status === 201 ? (sugJson.mock ? '(demo mode)' : '(live AI)') : sugJson.error);

  const hist = await (await fetch(`${BASE}/projects/${created.id}/suggestions`)).json();
  if (sug.status === 201) check(hist.length >= 1, 'suggestion history is stored in MongoDB');

  const del = await fetch(`${BASE}/projects/${created.id}`, { method: 'DELETE' });
  check(del.status === 204, 'project can be deleted');

  console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('Smoke test crashed:', e.message); process.exit(1); });
