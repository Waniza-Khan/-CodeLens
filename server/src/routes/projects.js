const express = require('express');
const multer = require('multer');
const mongoose = require('mongoose');
const config = require('../config');
const Project = require('../models/Project');
const Suggestion = require('../models/Suggestion');
const { extractSources } = require('../services/zipService');
const { analyze } = require('../services/analyzer');
const { impactOf } = require('../services/graph');
const { suggestImprovement } = require('../services/aiService');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.upload.maxBytes, files: 1 },
  fileFilter: (req, file, cb) => {
    const okName = /\.zip$/i.test(file.originalname);
    const okType = ['application/zip', 'application/x-zip-compressed', 'application/octet-stream', 'multipart/x-zip'].includes(file.mimetype);
    if (!okName || !okType) {
      const err = new Error('Only .zip files are accepted.');
      err.status = 415;
      return cb(err);
    }
    cb(null, true);
  }
});

const validId = (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid project id.' });
  next();
};

// POST /api/projects  — upload ZIP, analyze, store
router.post('/', upload.single('project'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Attach a ZIP file in the "project" field.' });
    const { files, skipped } = extractSources(req.file.buffer);
    const result = analyze(files);
    const name = (req.body.name || req.file.originalname.replace(/\.zip$/i, '')).slice(0, 80);
    const project = await Project.create({ name, originalFileName: req.file.originalname, ...result, files });
    res.status(201).json({ id: project._id, name, skippedEntries: skipped, summary: result.summary });
  } catch (e) { next(e); }
});

// GET /api/projects — list saved projects
router.get('/', async (req, res, next) => {
  try {
    const list = await Project.find({}, 'name summary createdAt').sort({ createdAt: -1 }).limit(50).lean();
    res.json(list);
  } catch (e) { next(e); }
});

// GET /api/projects/:id — full analysis (graph, metrics, cycles)
router.get('/:id', validId, async (req, res, next) => {
  try {
    const p = await Project.findById(req.params.id).lean();
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    res.json(p);
  } catch (e) { next(e); }
});

// DELETE /api/projects/:id
router.delete('/:id', validId, async (req, res, next) => {
  try {
    await Project.findByIdAndDelete(req.params.id);
    await Suggestion.deleteMany({ project: req.params.id });
    res.status(204).end();
  } catch (e) { next(e); }
});

// GET /api/projects/:id/file?path=... — source of one file
router.get('/:id/file', validId, async (req, res, next) => {
  try {
    const p = await Project.findById(req.params.id).select('+files').lean();
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    const f = p.files.find((x) => x.path === req.query.path);
    if (!f) return res.status(404).json({ error: 'File not found in project.' });
    res.json(f);
  } catch (e) { next(e); }
});

// GET /api/projects/:id/impact?path=... — Change Impact Analysis
router.get('/:id/impact', validId, async (req, res, next) => {
  try {
    const p = await Project.findById(req.params.id).lean();
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    const adj = new Map(p.nodes.map((n) => [n.path, new Set()]));
    for (const e of p.edges) adj.get(e.source).add(e.target);
    const impact = impactOf(String(req.query.path || ''), adj);
    if (!impact) return res.status(404).json({ error: 'File not found in project.' });
    res.json({ ...impact, note: 'Static estimate: runtime and computed imports cannot be detected.' });
  } catch (e) { next(e); }
});

// POST /api/projects/:id/suggestions — AI suggestion for selected code
router.post('/:id/suggestions', validId, express.json({ limit: '100kb' }), async (req, res, next) => {
  try {
    const exists = await Project.exists({ _id: req.params.id });
    if (!exists) return res.status(404).json({ error: 'Project not found.' });
    const { code, filePath, focus } = req.body || {};
    const out = await suggestImprovement({ code, filePath, focus });
    const saved = await Suggestion.create({ project: req.params.id, filePath, originalCode: code, focus, ...out });
    res.status(201).json(saved);
  } catch (e) { next(e); }
});

// GET /api/projects/:id/suggestions — history
router.get('/:id/suggestions', validId, async (req, res, next) => {
  try {
    const list = await Suggestion.find({ project: req.params.id }).sort({ createdAt: -1 }).limit(30).lean();
    res.json(list);
  } catch (e) { next(e); }
});

module.exports = router;
