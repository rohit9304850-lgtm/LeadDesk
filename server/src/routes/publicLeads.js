const express = require('express');
const rateLimit = require('express-rate-limit');
const Lead = require('../models/Lead');
const { leadSchema } = require('../utils/validation');

function createPublicLeadsRouter() {
  const router = express.Router();
  const leadSubmissionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Submission limit reached. Please try again later.' }
});

router.post('/', leadSubmissionLimiter, async (req, res, next) => {
  try {
    const parsed = leadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Please correct the submitted details.',
        details: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message
        }))
      });
    }

    const data = parsed.data;
    if (data.website && data.website.trim() !== '') {
      return res.status(400).json({ error: 'Submission rejected.' });
    }

    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existingLead = await Lead.findOne({
      lastEnquiryAt: { $gte: cutoff },
      $or: [
        { email: data.email.toLowerCase() },
        { phone: data.phone }
      ]
    }).sort({ createdAt: -1 });

    const leadFields = {
      name: data.name,
      email: data.email.toLowerCase(),
      phone: data.phone,
      company: data.company || '',
      budget: data.budget,
      message: data.message,
      lastEnquiryAt: new Date()
    };

    if (existingLead) {
      Object.assign(existingLead, leadFields);
      await existingLead.save();
      return res.status(200).json({
        message: 'Your existing enquiry has been updated.',
        duplicate: true
      });
    }

    await Lead.create({
      ...leadFields,
      status: 'new',
      statusHistory: [{ status: 'new', changedAt: new Date() }]
    });

    return res.status(201).json({ message: 'Your enquiry has been submitted.', duplicate: false });
  } catch (error) {
    return next(error);
  }
});

  return router;
}

module.exports = createPublicLeadsRouter;
