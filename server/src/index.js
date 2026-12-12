const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const config = require('./config');
const projects = require('./routes/projects');
const analyzeRoutes = require('./routes/analyze');

const app = express();
app.use(helmet());
app.use(cors({ origin: config.clientOrigin }));

app.get('/api/health', (req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));
app.use('/api/projects', projects);
app.use('/api', analyzeRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message || 'Server error.';
  if (err.code === 'LIMIT_FILE_SIZE') { status = 413; message = `File too large (max ${config.upload.maxBytes / 1024 / 1024} MB).`; }
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Unexpected server error.' : message });
});

if (require.main === module) {
  mongoose.connect(config.mongoUri)
    .then(() => app.listen(config.port, () => console.log(`CodeLens API on :${config.port}`)))
    .catch((e) => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
}

module.exports = app;
