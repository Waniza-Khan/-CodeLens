const mongoose = require('mongoose');

const FunctionSchema = new mongoose.Schema({
  name: String, line: Number, endLine: Number, complexity: Number
}, { _id: false });

const NodeSchema = new mongoose.Schema({
  path: String,
  loc: Number,
  complexity: Number,
  fanIn: Number,
  fanOut: Number,
  flags: [String],
  parseError: String,
  unresolvedImports: [String],
  functions: [FunctionSchema]
}, { _id: false });

const EdgeSchema = new mongoose.Schema({
  source: String, target: String, kind: String, line: Number
}, { _id: false });

const IssueSchema = new mongoose.Schema({
  id: String,
  file: String,
  line: Number,
  column: Number,
  severity: { type: String, enum: ['error', 'warning', 'info'] },
  rule: String,
  category: String,
  title: String,
  message: String,
  fix: String,
  cycle: Number
}, { _id: false });

const FileSchema = new mongoose.Schema({
  path: String,
  content: String
}, { _id: false });

const ProjectSchema = new mongoose.Schema({
  name: { type: String, required: true },
  source: { type: String, enum: ['zip', 'files'], default: 'zip' },
  originalFileName: String,
  nodes: [NodeSchema],
  edges: [EdgeSchema],
  cycles: [[String]],
  issues: [IssueSchema],
  summary: {
    files: Number, edges: Number, totalLoc: Number, avgComplexity: Number,
    cycleCount: Number, flaggedFiles: Number, parseErrors: Number, healthScore: Number,
    issueCounts: { error: Number, warning: Number, info: Number },
    thresholds: { fanIn: Number, fanOut: Number, loc: Number, complexity: Number }
  },
  // Non-JavaScript files are stored for viewing and AI review only (not statically analysed).
  otherFiles: [{ _id: false, path: String }],
  // Source text is stored so users can view code and request AI help after reopening a project.
  files: { type: [FileSchema], select: false }
}, { timestamps: true });

module.exports = mongoose.model('Project', ProjectSchema);
