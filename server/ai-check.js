/** Quick test of the AI connection: npm run ai-check */
const config = require('./src/config');
const { callModel } = require('./src/services/aiService');
try { require('dns').setDefaultResultOrder('ipv4first'); } catch (_) { /* ignore */ }

(async () => {
  const { provider, model, key, mock, url } = config.ai;
  console.log('Node.js      :', process.version, parseInt(process.versions.node, 10) >= 18 ? '(ok)' : '(TOO OLD, need 18+)');
  console.log('AI provider  :', provider);
  console.log('AI model     :', model);
  console.log('Endpoint     :', url);
  console.log('Key present  :', key ? `yes (${key.length} characters)` : 'NO. Add AI_API_KEY to server/.env');
  console.log('Demo mode    :', mock ? 'ON (AI_MOCK=true, no real AI calls are made)' : 'off');
  if (!key) process.exit(1);
  console.log('\nAsking the AI to say "ok"...');
  try {
    const t = Date.now();
    const reply = await callModel({ prompt: 'Reply with exactly the word: ok' });
    console.log(`SUCCESS in ${Date.now() - t} ms. The AI replied: ${reply.slice(0, 60)}`);
  } catch (e) {
    console.log('FAILED:', e.message);
    process.exit(1);
  }
})();
