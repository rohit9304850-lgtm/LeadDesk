function requireAdmin(req, res, next) {
  if (req.session && req.session.adminAuthenticated === true) {
    return next();
  }
  return res.status(401).json({ error: 'Authentication required' });
}

function requireAllowedOrigin(req, res, next) {
  const allowedOrigin = process.env.CLIENT_URL;
  const origin = req.get('origin');

  // Browsers send Origin on cross-origin state-changing requests. Reject other sites.
  if (allowedOrigin && origin && origin !== allowedOrigin) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  return next();
}

module.exports = { requireAdmin, requireAllowedOrigin };
