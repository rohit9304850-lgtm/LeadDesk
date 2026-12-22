const dns = require('node:dns');

// Configure DNS before loading Mongoose or the MongoDB driver.
dns.setServers(['8.8.8.8', '8.8.4.4']);

require('dotenv').config();

const connectDatabase = require('./config/db');
const { createApp } = require('./app');

const {
  startWebhookRetryWorker,
  processWebhookRetries
} = require('./jobs/webhookRetry');

async function startServer() {
  try {
    if (process.env.NODE_ENV === 'production') {
      const required = [
        'MONGODB_URI',
        'CLIENT_URL',
        'ADMIN_PASSWORD',
        'SESSION_SECRET',
        'CRON_SECRET'
      ];

      const missing = required.filter((key) => !process.env[key]);

      if (missing.length) {
        throw new Error(
          `Missing production environment variables: ${missing.join(', ')}`
        );
      }
    }

    await connectDatabase();

    console.log('MongoDB connected successfully.');

    const app = createApp();
    const port = Number(process.env.PORT) || 5000;

    app.listen(port, () => {
      console.log(`LeadDesk API listening on port ${port}`);
    });

    startWebhookRetryWorker();

    processWebhookRetries().catch((error) => {
      console.error('Initial webhook retry run failed:', error.message);
    });

  } catch (error) {
    console.error('Unable to start LeadDesk API:', error.message);
    console.error('Error name:', error.name);
    console.error('Error code:', error.code || 'Not available');

    if (error.cause) {
      console.error('Underlying cause:', error.cause.message);
    }

    if (error.reason?.servers instanceof Map) {
      for (const [address, server] of error.reason.servers) {
        console.error('MongoDB server diagnostic:', address, {
          type: server.type,
          error: server.error?.message || 'No detailed error',
          code: server.error?.code || 'Not available'
        });
      }
    }

    if (error.reason?.type) {
      console.error('MongoDB topology:', error.reason.type);
    }

    process.exit(1);
  }
}

startServer();
