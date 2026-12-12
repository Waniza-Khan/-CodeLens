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
// Features that need MongoDB answer clearly instead of hanging when the database is down.
const needsDb = (req, res, next) => {
  if (mongoose.connection.readyState === 1) return next();
  res.status(503).json({ error: 'The database is not connected. Start MongoDB and restart the server to save or reopen projects. Pasting code and the demo still work.' });
};
app.use('/api/projects', needsDb, projects);
app.post('/api/analyze/files', needsDb);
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
  app.listen(config.port, () => console.log(`CodeLens API on http://localhost:${config.port}`));
  mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 })
    .then(() => console.log('MongoDB connected'))
    .catch((e) => console.warn(`MongoDB is not connected (${e.message}). The app runs, but saving projects is disabled.`));
}

module.exports = app;
