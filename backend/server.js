// Entry point: reads the environment, connects the data store, starts the API.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const createApp = require('./app');
const createGemini = require('./services/gemini');

async function openStore() {
  if (process.env.STORE === 'memory') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('STORE=memory loses all data on restart, so it is not allowed in production.');
    }
    console.warn('[DB] Using the in-memory store. Data disappears when the server stops.');
    return require('./store/memoryStore')();
  }
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set. Add it to backend/.env.');
  return require('./store/mongoStore').connect(process.env.MONGO_URI);
}

async function start() {
  const store = await openStore();
  const app = createApp({
    store,
    ai: createGemini({ key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL }),
    origins: (process.env.CLIENT_ORIGIN || '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean),
    production: process.env.NODE_ENV === 'production'
  });
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`[Server] Kairos API running on port ${port}`));
}

start().catch((err) => {
  console.error(`[Server] Could not start: ${err.message}`);
  process.exit(1);
});
