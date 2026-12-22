const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');

const createPublicLeadsRouter = require('./routes/publicLeads');
const authRouter = require('./routes/auth');
const adminLeadsRouter = require('./routes/adminLeads');
const cronRouter = require('./routes/cron');

function createApp(options = {}) {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:']
      }
    }
  }));

  app.use(cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true
  }));

  app.use(express.json({ limit: '20kb' }));

  const sessionOptions = {
    name: 'leaddesk.sid',
    secret: process.env.SESSION_SECRET || 'development-only-change-this-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 8 * 60 * 60 * 1000
    }
  };

  if (options.sessionStore) {
    sessionOptions.store = options.sessionStore;
  } else if (process.env.NODE_ENV !== 'test' && process.env.MONGODB_URI) {
    sessionOptions.store = MongoStore.create({
      mongoUrl: process.env.MONGODB_URI,
      collectionName: 'sessions',
      ttl: 8 * 60 * 60
    });
  }

  app.use(session(sessionOptions));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/leads', createPublicLeadsRouter());
  app.use('/api/admin', authRouter);
  app.use('/api/admin', adminLeadsRouter);
  app.use('/api/cron', cronRouter);

  app.use((req, res) => {
    res.status(404).json({ error: 'Route not found.' });
  });

  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({
      error: 'Something went wrong. Please try again.'
    });
  });

  return app;
}

module.exports = { createApp };
