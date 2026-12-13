const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const config = require('../src/config');
const ai = require('../src/services/aiService');
const app = require('../src/index');

/** Tiny fake AI provider so every adapter can be tested without a real key. */
function fakeProvider(handler) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const out = handler(req, JSON.parse(body || '{}'));
        res.writeHead(out.status || 200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(out.json || {}));
      });
    });
    server.listen(0, () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function withAi(settings, fn) {
  const saved = { ...config.ai };
  Object.assign(config.ai, settings);
  try { return await fn(); } finally { Object.assign(config.ai, saved); }
}

const reply = JSON.stringify({ suggestedCode: 'const a = 1;', explanation: 'Used const.' });

test('anthropic adapter sends key header and reads content[].text', async () => {
  let seen;
  const { server, url } = await fakeProvider((req, body) => { seen = { h: req.headers, body }; return { json: { content: [{ text: reply }] } }; });
  const out = await withAi({ provider: 'anthropic', url, key: 'k1', mock: false }, () => ai.suggestImprovement({ code: 'var a = 1;' }));
  server.close();
  assert.strictEqual(out.suggestedCode, 'const a = 1;');
  assert.strictEqual(seen.h['x-api-key'], 'k1');
  assert.ok(seen.body.messages[0].content.some((c) => c.type === 'text'));
});

test('openai adapter sends bearer token and reads choices[0].message.content', async () => {
  let seen;
  const { server, url } = await fakeProvider((req) => { seen = req.headers; return { json: { choices: [{ message: { content: reply } }] } }; });
  const out = await withAi({ provider: 'openai', url, key: 'k2', mock: false }, () => ai.suggestImprovement({ code: 'var a = 1;' }));
  server.close();
  assert.strictEqual(out.explanation, 'Used const.');
  assert.strictEqual(seen.authorization, 'Bearer k2');
});

test('gemini adapter sends x-goog-api-key and reads candidates parts', async () => {
  let seen;
  const { server, url } = await fakeProvider((req) => { seen = { h: req.headers, u: req.url }; return { json: { candidates: [{ content: { parts: [{ text: reply }] } }] } }; });
  const out = await withAi({ provider: 'gemini', url: `${url}/v1beta/models`, model: 'm1', key: 'k3', mock: false }, () => ai.suggestImprovement({ code: 'var a = 1;' }));
  server.close();
  assert.strictEqual(out.suggestedCode, 'const a = 1;');
  assert.strictEqual(seen.h['x-goog-api-key'], 'k3');
  assert.ok(seen.u.endsWith('/m1:generateContent'));
});

test('image extraction sends the image and returns the transcribed code', async () => {
  let body;
  const { server, url } = await fakeProvider((req, b) => { body = b; return { json: { content: [{ text: '```js\nlet x = 1;\n```' }] } }; });
  const out = await withAi({ provider: 'anthropic', url, key: 'k', mock: false }, () => ai.extractCodeFromImage({ buffer: Buffer.from('png'), mime: 'image/png' }));
  server.close();
  assert.strictEqual(out.code, 'let x = 1;');
  assert.ok(body.messages[0].content.some((c) => c.type === 'image'));
});

test('review parses JSON issues and clamps bad values', async () => {
  const issues = JSON.stringify({ issues: [{ line: '4', severity: 'weird', title: 'T', message: 'M', fix: 'F' }] });
  const { server, url } = await fakeProvider(() => ({ json: { content: [{ text: issues }] } }));
  const out = await withAi({ provider: 'anthropic', url, key: 'k', mock: false }, () => ai.reviewCode({ code: 'x = 1', language: 'python' }));
  server.close();
  assert.strictEqual(out.issues[0].line, 4);
  assert.strictEqual(out.issues[0].severity, 'info');
});

test('provider errors become clear messages', async () => {
  for (const [status, re] of [[401, /rejected the API key/], [429, /busy|quota/], [404, /not found/]]) {
    const { server, url } = await fakeProvider(() => ({ status, json: {} }));
    await assert.rejects(withAi({ provider: 'anthropic', url, key: 'k', mock: false }, () => ai.suggestImprovement({ code: 'x' })), (e) => re.test(e.message));
    server.close();
  }
});

test('no key and no demo mode gives a setup message, never a crash', async () => {
  await assert.rejects(withAi({ key: '', mock: false }, () => ai.suggestImprovement({ code: 'x' })), (e) => e.status === 503 && /AI_API_KEY/.test(e.message));
});

test('too-long selection is refused before any AI call', async () => {
  await assert.rejects(ai.suggestImprovement({ code: 'x'.repeat(config.ai.maxCodeChars + 1) }), (e) => e.status === 413);
});

test('demo mode answers without a key and is marked as mock', async () => {
  const out = await withAi({ key: '', mock: true }, () => ai.suggestImprovement({ code: 'var a = 1;\nif (a == 2) {}' }));
  assert.strictEqual(out.mock, true);
  assert.ok(out.suggestedCode.includes('const a') && out.suggestedCode.includes('==='));
});

test('HTTP: snippet endpoint returns issues with lines; bad input is rejected clearly', async () => {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  let r = await post('/api/analyze/snippet', { code: 'const a = ;\nvar b = 1;' });
  let j = await r.json();
  assert.strictEqual(r.status, 200);
  assert.ok(j.issues.some((i) => i.rule === 'syntax' && i.line === 1));
  assert.ok(typeof j.summary.healthScore === 'number');

  r = await post('/api/analyze/snippet', { code: '   ' });
  assert.strictEqual(r.status, 400);
  r = await post('/api/analyze/snippet', { code: 'x = 1', filename: 'a.py' });
  assert.strictEqual(r.status, 422);

  const s = await (await fetch(base + '/api/ai/status')).json();
  assert.ok(['demo', 'live', 'off'].includes(s.mode));
  server.close();
});

test('HTTP: built-in demo project needs no database and has a mix of issue types', async () => {
  const server = app.listen(0);
  const j = await (await fetch(`http://127.0.0.1:${server.address().port}/api/demo`)).json();
  server.close();
  const rulesSeen = new Set(j.issues.map((i) => i.rule));
  for (const r of ['syntax', 'no-undef', 'circular-dependency', 'complexity', 'eqeqeq', 'unused-import']) assert.ok(rulesSeen.has(r), `demo should show ${r}`);
  assert.ok(j.files.length >= 9);
});

/* ---------- Fix everything: the AI proposes, CodeLens verifies ---------- */
const BROKEN = `var total = 0;\nfunction add(items) {\n  for (var i = 0; i < items.length; i++) {\n    if (items[i].price == null) continue;\n    total += items[i].price * quantity;\n  }\n  return total;\n}\nexport { add };\n`;
const FIXED = `let total = 0;\nfunction add(items, quantity = 1) {\n  for (let i = 0; i < items.length; i++) {\n    if (items[i].price === null) continue;\n    total += items[i].price * quantity;\n  }\n  return total;\n}\nexport { add };\n`;

test('fix: AI answer is re-checked by CodeLens and the after-counts come from the analyzer', async () => {
  let calls = 0;
  const { server, url } = await fakeProvider(() => { calls++; return { json: { content: [{ text: JSON.stringify({ fixedCode: FIXED, explanation: 'Added a quantity parameter with default 1.' }) }] } }; });
  const out = await withAi({ provider: 'anthropic', url, key: 'k', mock: false }, () => ai.fixCode({ code: BROKEN }));
  server.close();
  assert.strictEqual(calls, 1);
  assert.ok(out.before.error >= 1, 'before had an error');
  assert.strictEqual(out.after.error, 0);
  assert.strictEqual(out.after.warning, 0);
  assert.strictEqual(out.rounds, 1);
  assert.strictEqual(out.changed, true);
});

test('fix: if the first answer still has problems, CodeLens asks once more with what remains', async () => {
  const bodies = [];
  const replies = [BROKEN.replace('var total', 'let total'), FIXED];
  const { server, url } = await fakeProvider((req, body) => { bodies.push(JSON.stringify(body)); return { json: { content: [{ text: JSON.stringify({ fixedCode: replies[bodies.length - 1], explanation: 'round ' + bodies.length }) }] } }; });
  const out = await withAi({ provider: 'anthropic', url, key: 'k', mock: false }, () => ai.fixCode({ code: BROKEN }));
  server.close();
  assert.strictEqual(out.rounds, 2);
  assert.strictEqual(out.after.error, 0);
  assert.ok(/quantity/.test(bodies[1]), 'second request lists the remaining problem');
});

test('fix: clean code still gets a logic review; an unchanged answer means no bug was found', async () => {
  let calls = 0;
  const { server, url } = await fakeProvider(() => { calls++; return { json: { content: [{ text: `---EXPLANATION---\nNo bugs found.\n---CODE---\n${FIXED}---END---` }] } }; });
  const out = await withAi({ provider: 'anthropic', url, key: 'k', mock: false }, () => ai.fixCode({ code: FIXED }));
  server.close();
  assert.strictEqual(calls, 1);
  assert.strictEqual(out.changed, false);
  assert.strictEqual(out.after.error, 0);
});

const markerReply = (code, exp = 'Fixed it.') => ({ json: { content: [{ text: `---EXPLANATION---\n${exp}\n---CODE---\n${code}---END---` }] } });

test('fix: marker format keeps the complete file exactly, including quotes, backticks and braces', async () => {
  const tricky = FIXED.replace('return total;', 'return `${total}` && total; // "quoted" \\n');
  const { server, url } = await fakeProvider(() => markerReply(tricky));
  const out = await withAi({ provider: 'anthropic', url, key: 'k', mock: false }, () => ai.fixCode({ code: BROKEN }));
  server.close();
  assert.strictEqual(out.fixedCode, tricky);
});

test('fix: an answer cut off by the token limit is never shown as the fixed file', async () => {
  const { server, url } = await fakeProvider(() => ({ json: { stop_reason: 'max_tokens', content: [{ text: '---EXPLANATION---\nx\n---CODE---\nlet total = 0;\nfunction add(items' }] } }));
  await withAi({ provider: 'anthropic', url, key: 'k', mock: false }, async () => {
    await assert.rejects(() => ai.fixCode({ code: BROKEN }), /cut off/);
  });
  server.close();
});

test('fix: an answer that drops a function or uses a "rest of code" placeholder is rejected', async () => {
  const big = Array.from({ length: 6 }, (_, i) => `function f${i}(a) {\n  return a + ${i} + missing${i};\n}`).join('\n') + '\nexport { f0 };\n';
  const dropped = big.replace(/function f3[\s\S]*?\n}\n/, '').replace(/missing\d/g, '0');
  assert.ok(ai.lostCode(big, dropped), 'dropped function detected');
  assert.ok(ai.lostCode(big, big.replace('function f2', '// ... rest of the code unchanged\nfunction f2')), 'placeholder detected');
  assert.strictEqual(ai.lostCode(big, big.replace(/missing\d/g, '0')), '');
  const { server, url } = await fakeProvider(() => markerReply(dropped));
  await withAi({ provider: 'anthropic', url, key: 'k', mock: false }, async () => {
    await assert.rejects(() => ai.fixCode({ code: big }), /left out part of your code/);
  });
  server.close();
});

test('fix: a long file gets a large output budget', async () => {
  const bodies = [];
  const long = Array.from({ length: 300 }, (_, i) => `function g${i}(a) { return a + ${i}; }`).join('\n') + '\nconst z = undefinedThing;\nexport { g0, z };\n';
  const { server, url } = await fakeProvider((req, body) => { bodies.push(body); return markerReply(long.replace('undefinedThing', '1')); });
  const out = await withAi({ provider: 'anthropic', url, key: 'k', mock: false }, () => ai.fixCode({ code: long }));
  server.close();
  assert.ok(bodies[0].max_tokens > 4096, 'budget scales with file size: ' + bodies[0].max_tokens);
  assert.ok(out.fixedCode.includes('function g299'));
  assert.strictEqual(out.after.error, 0);
});

test('fix: demo mode returns a verified result and is marked as mock', async () => {
  const out = await withAi({ key: '', mock: true }, () => ai.fixCode({ code: 'var a = 1;\nif (a == 2) {}\nexport { a };' }));
  assert.strictEqual(out.mock, true);
  assert.ok(out.after.warning + out.after.info < out.before.warning + out.before.info);
});

test('network failure message includes the technical reason', async () => {
  await assert.rejects(
    withAi({ provider: 'anthropic', url: 'http://127.0.0.1:59999', key: 'k', mock: false }, () => ai.suggestImprovement({ code: 'x' })),
    (e) => e.status === 502 && /ECONNREFUSED/.test(e.message)
  );
});

test('HTTP: /api/ai/fix works in demo mode', async () => {
  const server = app.listen(0);
  const saved = { ...config.ai };
  Object.assign(config.ai, { key: '', mock: true });
  const r = await fetch(`http://127.0.0.1:${server.address().port}/api/ai/fix`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'var a = 1;\nexport { a };' }) });
  Object.assign(config.ai, saved);
  server.close();
  const j = await r.json();
  assert.strictEqual(r.status, 200);
  assert.ok(j.fixedCode.includes('const a'));
});
