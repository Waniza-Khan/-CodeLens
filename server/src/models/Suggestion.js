const mongoose = require('mongoose');

const SuggestionSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  filePath: String,
  originalCode: String,
  suggestedCode: String,
  explanation: String,
  focus: { type: String, enum: ['clarity', 'naming', 'structure', 'all'], default: 'all' },
  mock: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('Suggestion', SuggestionSchema);
