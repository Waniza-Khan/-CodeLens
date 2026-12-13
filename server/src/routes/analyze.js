const express = require('express');
const multer = require('multer');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const config = require('../config');
const Project = require('../models/Project');
const Suggestion = require('../models/Suggestion');
const { analyze } = require('../services/analyzer');
const ai = require('../services/aiService');

const router = express.Router();
const JS_EXT = new Set(config.sourceExtensions);
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const memory = multer.memoryStorage();
const uploadFiles = multer({
  storage: memory,
  limits: { fileSize: config.upload.maxFileBytes, files: 100 }
});
const uploadImage = multer({
  storage: memory,
  limits: { fileSize: config.upload.maxImageBytes, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!IMAGE_TYPES.includes(file.mimetype)) {
      const err = new Error('Only PNG, JPEG or WebP images are accepted.');
      err.status = 415;
      return cb(err);
    }
    cb(null, true);
  }
});

const isLikelyText = (buf) => !buf.subarray(0, 4000).includes(0);
const safeName = (n) => path.posix.normalize(String(n).replace(/\\/g, '/')).replace(/^(\.\.\/)+/, '').replace(/^\//, '');

/**
 * POST /api/analyze/snippet  { code, filename? }
 * Live check of pasted code. Nothing is stored. Fast enough to call while typing.
 */
router.post('/analyze/snippet', express.json({ limit: '300kb' }), (req, res, next) => {
  try {
    const { code, filename } = req.body || {};
    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ error: 'Paste some code to check.' });
    }
    if (code.length > 200000) return res.status(413).json({ error: 'That code is too long to check here (limit 200,000 characters).' });
    const name = safeName(filename || 'pasted-code.js');
    if (!JS_EXT.has(path.posix.extname(name).toLowerCase())) {
      return res.status(422).json({ error: 'Static checks support .js, .jsx, .mjs and .cjs. Use AI review for other languages.' });
    }
    const files = [{ path: name, content: code }];
    res.json({ name, files, ...analyze(files) });
  } catch (e) { next(e); }
});

/**
 * POST /api/analyze/files  (multipart: files[], optional name)
 * Several loose files. JavaScript files are analysed and saved; other text files are kept for viewing and AI review.
 */
router.post('/analyze/files', uploadFiles.array('files', 100), async (req, res, next) => {
  try {
    const list = req.files || [];
    if (!list.length) return res.status(400).json({ error: 'Choose at least one file.' });
    const js = [];
    const other = [];
    const rejected = [];
    for (const f of list) {
      const name = safeName(f.originalname);
      if (!isLikelyText(f.buffer)) { rejected.push(name); continue; }
      const entry = { path: name, content: f.buffer.toString('utf8') };
      (JS_EXT.has(path.posix.extname(name).toLowerCase()) ? js : other).push(entry);
    }
    if (!js.length && !other.length) {
      return res.status(422).json({ error: 'None of those files contain readable text. Upload source code files, or use the image option for screenshots.' });
    }
    const result = analyze(js);
    const name = (req.body.name || (js[0] || other[0]).path).slice(0, 80);
    const project = await Project.create({
      name, source: 'files', ...result,
      otherFiles: other.map((o) => ({ path: o.path })),
      files: [...js, ...other]
    });
    res.status(201).json({ id: project._id, name, summary: result.summary, otherFiles: other.map((o) => o.path), rejected });
  } catch (e) { next(e); }
});

/**
 * POST /api/analyze/image  (multipart: image)
 * AI reads the code from a screenshot; the text is then checked like pasted code.
 */
router.post('/analyze/image', uploadImage.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Attach a PNG, JPEG or WebP image in the "image" field.' });
    const { code, mock } = await ai.extractCodeFromImage({ buffer: req.file.buffer, mime: req.file.mimetype });
    const files = [{ path: 'from-image.js', content: code }];
    res.json({ name: 'from-image.js', extractedCode: code, mock, files, ...analyze(files) });
  } catch (e) { next(e); }
});

/** POST /api/ai/suggest { code, filePath?, focus?, projectId? } — advisory suggestion for selected code. */
router.post('/ai/suggest', express.json({ limit: '100kb' }), async (req, res, next) => {
  try {
    const { code, filePath, focus, projectId, problem } = req.body || {};
    const out = await ai.suggestImprovement({ code, filePath, focus, problem });
    let id = null;
    if (projectId && mongoose.isValidObjectId(projectId) && (await Project.exists({ _id: projectId }))) {
      const saved = await Suggestion.create({ project: projectId, filePath, originalCode: code, focus, ...out });
      id = saved._id;
    }
    res.status(201).json({ id, filePath, originalCode: code, ...out });
  } catch (e) { next(e); }
});


/** POST /api/ai/fix { code, filename? } — corrected version of the whole file, re-checked by CodeLens. Never changes stored files. */
router.post('/ai/fix', express.json({ limit: '100kb' }), async (req, res, next) => {
  try {
    const { code, filename } = req.body || {};
    res.json(await ai.fixCode({ code, filename }));
  } catch (e) { next(e); }
});

/** POST /api/ai/review { code, filename?, language? } — AI review for languages static analysis does not cover. */
router.post('/ai/review', express.json({ limit: '200kb' }), async (req, res, next) => {
  try {
    const { code, filename, language } = req.body || {};
    res.json(await ai.reviewCode({ code, filename, language }));
  } catch (e) { next(e); }
});

/** GET /api/ai/status — lets the UI show whether AI is live, demo or off. */
router.get('/ai/status', (req, res) => {
  const { mock, key, provider, model } = config.ai;
  res.json({ mode: mock ? 'demo' : key ? 'live' : 'off', provider: mock || !key ? null : provider, model: mock || !key ? null : model });
});

/** GET /api/demo — analysis of the built-in demo project. Needs no database, so it always works. */
const DEMO_DIR = path.join(__dirname, '..', '..', 'demo-project');
let demoCache = null;
function loadDemoFiles(dir = DEMO_DIR, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...loadDemoFiles(path.join(dir, entry.name), rel));
    else out.push({ path: rel, content: fs.readFileSync(path.join(dir, entry.name), 'utf8') });
  }
  return out;
}
router.get('/demo', (req, res, next) => {
  try {
    if (!demoCache) {
      const files = loadDemoFiles();
      demoCache = { name: 'Demo shop (built-in)', files, ...analyze(files) };
    }
    res.json(demoCache);
  } catch (e) { next(e); }
});

module.exports = router;
