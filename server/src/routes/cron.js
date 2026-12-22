const express = require('express');
const crypto = require('crypto');
const Lead = require('../models/Lead');
const { BUDGET_VALUES, STATUS_VALUES } = require('../models/Lead');

const router = express.Router();

function getYesterdayRangeIST(now = new Date()) {
  const istDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
  const [year, month, day] = istDate.split('-').map(Number);
  const todayStartUTC = Date.UTC(year, month - 1, day) - (5 * 60 + 30) * 60_000;
  const start = new Date(todayStartUTC - 24 * 60 * 60 * 1000);
  const end = new Date(todayStartUTC);
  const yesterdayDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(start.getTime() + (5 * 60 + 30) * 60_000));
  return { start, end, date: yesterdayDate };
}

function safeSecretMatch(received, expected) {
  if (!received || !expected) return false;
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

router.post('/daily', async (req, res, next) => {
  try {
    const secret = req.get('x-cron-secret');
    if (!safeSecretMatch(secret, process.env.CRON_SECRET)) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }

    const { start, end, date } = getYesterdayRangeIST();
    const groups = await Lead.aggregate([
      { $match: { createdAt: { $gte: start, $lt: end } } },
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          byBudget: [{ $group: { _id: '$budget', count: { $sum: 1 } } }]
        }
      }
    ]);

    const summary = groups[0] || { byStatus: [], byBudget: [] };
    const byStatus = Object.fromEntries(STATUS_VALUES.map((status) => [status, 0]));
    const byBudget = Object.fromEntries(BUDGET_VALUES.map((budget) => [budget, 0]));
    summary.byStatus.forEach((item) => { byStatus[item._id] = item.count; });
    summary.byBudget.forEach((item) => { byBudget[item._id] = item.count; });
    const totalLeads = Object.values(byStatus).reduce((sum, count) => sum + count, 0);

    return res.json({ date, totalLeads, byStatus, byBudget });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
