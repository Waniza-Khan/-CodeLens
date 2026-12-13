const app = require('../server/src/index');
const config = require('../server/src/config');
const mongoose = require('../server/node_modules/mongoose');

let connecting = null;
function connectDb() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connecting) {
    connecting = mongoose
      .connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 })
      .catch((e) => console.warn('MongoDB not connected:', e.message))
      .finally(() => { connecting = null; });
  }
  return connecting;
}

module.exports = async (req, res) => {
  await connectDb();
  return app(req, res);
};
