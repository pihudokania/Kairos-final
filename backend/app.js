// Builds the Express app. The store and AI client are passed in, so tests can
// run the real routes without a database or an API key.
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const authRoutes = require('./routes/auth');
const workspaceRoutes = require('./routes/workspace');
const aiRoutes = require('./routes/ai');
const requireUser = require('./middleware/requireUser');
const { notFound, errorHandler } = require('./middleware/errors');

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

module.exports = function createApp({ store, ai = null, origins = [], production = false }) {
  const app = express();
  app.set('trust proxy', 1); // Render puts one proxy in front of the app

  app.use(helmet());
  // Disallowed origins get no CORS headers, so the browser blocks them.
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || origins.includes(origin) || (!production && LOCAL_ORIGIN.test(origin)))
    })
  );
  app.use(express.json({ limit: '1mb' }));
  if (!production) app.use(morgan('dev'));

  app.get('/api/health', (req, res) => res.json({ success: true, status: 'ok' }));
  app.use('/api/auth', authRoutes({ store, ai }));
  app.use('/api/workspace', requireUser(store), workspaceRoutes({ store }));
  app.use('/api/ai', requireUser(store), aiRoutes({ ai }));

  app.use(notFound);
  app.use(errorHandler(production));
  return app;
};
