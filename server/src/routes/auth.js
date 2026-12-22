const express = require('express');
const rateLimit = require('express-rate-limit');
const { requireAllowedOrigin } = require('../middleware/requireAdmin');
const { loginSchema } = require('../utils/validation');

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' }
});

router.post('/login', loginLimiter, requireAllowedOrigin, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter the admin password.' });
    }

    const configuredPassword = process.env.ADMIN_PASSWORD;
    if (!configuredPassword) {
      return res.status(500).json({ error: 'Admin password is not configured.' });
    }

    // Hash both values to fixed-length buffers before timing-safe comparison.
    const crypto = require('crypto');
    const supplied = crypto.createHash('sha256').update(parsed.data.password).digest();
    const expected = crypto.createHash('sha256').update(configuredPassword).digest();
    const valid = crypto.timingSafeEqual(supplied, expected);

    if (!valid) {
      return res.status(401).json({ error: 'Invalid password.' });
    }

    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.adminAuthenticated = true;
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        return res.json({ ok: true });
      });
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/logout', requireAllowedOrigin, (req, res, next) => {
  if (!req.session) return res.json({ ok: true });
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('leaddesk.sid', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax'
    });
    return res.json({ ok: true });
  });
});

module.exports = router;
