require('dotenv').config();

const num = (v, d) => (Number.isFinite(Number(v)) && v !== undefined && v !== '' ? Number(v) : d);
const bool = (v) => ['1', 'true', 'yes', 'on'].includes(String(v || '').toLowerCase());

const PROVIDER_DEFAULTS = {
  anthropic: { url: 'https://api.anthropic.com/v1/messages', model: 'claude-sonnet-5-5' },
  openai: { url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/models', model: 'gemini-2.0-flash' }
};
const provider = (process.env.AI_PROVIDER || 'anthropic').toLowerCase();
const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.anthropic;

module.exports = {
  port: num(process.env.PORT, 5000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/codelens',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  upload: {
    maxBytes: num(process.env.MAX_UPLOAD_MB, 25) * 1024 * 1024,
    maxFiles: num(process.env.MAX_FILES, 2000),
    maxUnzippedBytes: num(process.env.MAX_UNZIPPED_MB, 120) * 1024 * 1024,
    maxFileBytes: 1024 * 1024, // single source file limit (1 MB)
    maxImageBytes: 5 * 1024 * 1024
  },
  ignoredDirs: ['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.cache', '__MACOSX'],
  sourceExtensions: ['.js', '.jsx', '.mjs', '.cjs'],
  thresholds: {
    fanIn: num(process.env.THRESHOLD_FAN_IN, 8),
    fanOut: num(process.env.THRESHOLD_FAN_OUT, 8),
    loc: num(process.env.THRESHOLD_LOC, 300),
    complexity: num(process.env.THRESHOLD_COMPLEXITY, 15)
  },
  ai: {
    provider: PROVIDER_DEFAULTS[provider] ? provider : 'anthropic',
    url: process.env.AI_API_URL || defaults.url,
    key: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || defaults.model,
    mock: bool(process.env.AI_MOCK), // demo mode: canned answers, no key needed
    maxCodeChars: 60000,
    timeoutMs: num(process.env.AI_TIMEOUT_MS, process.env.VERCEL ? 55000 : 120000)
  }
};
