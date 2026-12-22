const express = require('express');
const Lead = require('../models/Lead');
const { BUDGET_VALUES } = require('../models/Lead');
const { statusSchema } = require('../utils/validation');
const { requireAdmin, requireAllowedOrigin } = require('../middleware/requireAdmin');
const { queueQualifiedLeadWebhook } = require('../services/webhookService');

const router = express.Router();
router.use(requireAdmin);

function buildLeadQuery(query) {
  const filter = {};
  if (query.budget && BUDGET_VALUES.includes(query.budget)) {
    filter.budget = query.budget;
  }
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }
  return filter;
}

function toCsvValue(value) {
  const raw = String(value ?? '');
  // Prevent spreadsheet formula execution when an exported CSV is opened.
  const text = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
}

router.get('/leads', async (req, res, next) => {
  try {
    const leads = await Lead.find(buildLeadQuery(req.query)).sort({ createdAt: -1 }).lean();
    return res.json({ leads });
  } catch (error) {
    return next(error);
  }
});

router.patch('/leads/:id/status', requireAllowedOrigin, async (req, res, next) => {
  try {
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Select a valid lead status.' });
    }

    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    const previousStatus = lead.status;
    const nextStatus = parsed.data.status;
    if (previousStatus !== nextStatus) {
      const changedAt = new Date();
      lead.status = nextStatus;
      lead.statusHistory.push({ status: nextStatus, changedAt });
      await lead.save();

      if (nextStatus === 'qualified') {
        await queueQualifiedLeadWebhook(lead);
      }
    }

    return res.json({ lead });
  } catch (error) {
    return next(error);
  }
});

router.get('/leads/export.csv', async (req, res, next) => {
  try {
    const leads = await Lead.find(buildLeadQuery(req.query)).sort({ createdAt: -1 }).lean();
    const columns = ['name', 'email', 'phone', 'company', 'budget', 'message', 'status', 'createdAt'];
    const lines = [columns.map(toCsvValue).join(',')];
    for (const lead of leads) {
      lines.push(columns.map((column) => toCsvValue(lead[column])).join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="leaddesk-leads.csv"');
    return res.send(`\uFEFF${lines.join('\r\n')}`);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
