const AdmZip = require('adm-zip');
const path = require('path');
const config = require('../config');

/**
 * Safely reads source files from a ZIP buffer WITHOUT writing to disk or executing anything.
 * Protects against: zip-slip paths, zip bombs (size/file-count limits), oversized files,
 * ignored folders (node_modules etc.) and non-JavaScript files.
 */
function extractSources(buffer) {
  let zip;
  try {
    zip = new AdmZip(buffer);
  } catch (e) {
    const err = new Error('The uploaded file is not a valid ZIP archive.');
    err.status = 400;
    throw err;
  }

  const entries = zip.getEntries();
  const files = [];
  let totalBytes = 0;
  let skipped = 0;

  for (const entry of entries) {
    if (entry.isDirectory) continue;

    const normalized = path.posix.normalize(entry.entryName.replace(/\\/g, '/'));
    // zip-slip / absolute path protection
    if (normalized.startsWith('..') || normalized.startsWith('/') || normalized.includes('/../')) {
      skipped++;
      continue;
    }

    const parts = normalized.split('/');
    if (parts.some((p) => config.ignoredDirs.includes(p))) {
      skipped++;
      continue;
    }

    const ext = path.posix.extname(normalized).toLowerCase();
    if (!config.sourceExtensions.includes(ext)) continue;

    const size = entry.header.size;
    if (size > config.upload.maxFileBytes) {
      skipped++;
      continue;
    }

    totalBytes += size;
    if (totalBytes > config.upload.maxUnzippedBytes) {
      const err = new Error('The extracted project is too large to analyze.');
      err.status = 413;
      throw err;
    }
    if (files.length >= config.upload.maxFiles) {
      const err = new Error(`Too many source files (limit ${config.upload.maxFiles}).`);
      err.status = 413;
      throw err;
    }

    files.push({ path: normalized, content: entry.getData().toString('utf8') });
  }

  if (!files.length) {
    const err = new Error('No JavaScript files (.js, .jsx, .mjs, .cjs) were found in the ZIP.');
    err.status = 422;
    throw err;
  }

  return { files: stripCommonRoot(files), skipped };
}

/** If every file lives in one top-level folder (typical GitHub ZIP), remove it. */
function stripCommonRoot(files) {
  const first = files[0].path.split('/')[0];
  const allShare = files.every((f) => f.path.includes('/') && f.path.split('/')[0] === first);
  if (!allShare) return files;
  return files.map((f) => ({ ...f, path: f.path.slice(first.length + 1) }));
}

module.exports = { extractSources, stripCommonRoot };
