require('dotenv').config();

const dns = require('node:dns');

if (process.env.NODE_ENV !== 'production') {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

const connectDatabase = require('./config/db');
const { createApp } = require('./app');
const { startWebhookRetryWorker, processWebhookRetries } = require('./jobs/webhookRetry');

async function startServer() {
  try {
    if (process.env.NODE_ENV === 'production') {
      const required = ['MONGODB_URI', 'CLIENT_URL', 'ADMIN_PASSWORD', 'SESSION_SECRET', 'CRON_SECRET'];
      const missing = required.filter((key) => !process.env[key]);
      if (missing.length) throw new Error(`Missing production environment variables: ${missing.join(', ')}`);
    }

    await connectDatabase();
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
    process.exit(1);
  }
}

startServer();
