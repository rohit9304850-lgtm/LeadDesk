const cron = require('node-cron');
const WebhookDelivery = require('../models/WebhookDelivery');

const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];
const MAX_ATTEMPTS = 5;

async function deliverOne(delivery) {
  const url = process.env.QUALIFIED_WEBHOOK_URL;
  if (!url) throw new Error('QUALIFIED_WEBHOOK_URL is not configured');

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(delivery.payload),
    signal: AbortSignal.timeout(10_000)
  });

  if (!response.ok) {
    throw new Error(`Webhook returned HTTP ${response.status}`);
  }
}

async function processWebhookRetries() {
  const now = new Date();

  // Recover jobs left in processing after a server restart.
  await WebhookDelivery.updateMany(
    { state: 'processing', lockedAt: { $lte: new Date(now.getTime() - 5 * 60_000) } },
    { $set: { state: 'pending', lockedAt: null, nextAttemptAt: now } }
  );

  const due = await WebhookDelivery.find({ state: 'pending', nextAttemptAt: { $lte: now } })
    .sort({ nextAttemptAt: 1 })
    .limit(20);

  for (const item of due) {
    const claimed = await WebhookDelivery.findOneAndUpdate(
      { _id: item._id, state: 'pending' },
      { $set: { state: 'processing', lockedAt: new Date() } },
      { new: true }
    );
    if (!claimed) continue;

    const nextAttempt = claimed.attempts + 1;
    try {
      await deliverOne(claimed);
      await WebhookDelivery.updateOne(
        { _id: claimed._id },
        {
          $set: {
            state: 'delivered',
            attempts: nextAttempt,
            deliveredAt: new Date(),
            lockedAt: null,
            lastError: ''
          }
        }
      );
    } catch (error) {
      const exhausted = nextAttempt >= MAX_ATTEMPTS;
      const delay = RETRY_DELAYS_MS[Math.min(nextAttempt - 1, RETRY_DELAYS_MS.length - 1)];
      await WebhookDelivery.updateOne(
        { _id: claimed._id },
        {
          $set: {
            state: exhausted ? 'failed' : 'pending',
            attempts: nextAttempt,
            nextAttemptAt: new Date(Date.now() + delay),
            lockedAt: null,
            lastError: String(error.message || error).slice(0, 500)
          }
        }
      );
    }
  }
}

function startWebhookRetryWorker() {
  const task = cron.schedule('* * * * *', () => {
    processWebhookRetries().catch((error) => {
      console.error('Webhook retry worker failed:', error.message);
    });
  });
  return task;
}

module.exports = { processWebhookRetries, startWebhookRetryWorker };
