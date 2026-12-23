const rateLimit = require('express-rate-limit');

const limiter = (minutes, max, keyGenerator, message) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    max,
    ...(keyGenerator && { keyGenerator }),
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message }
  });

const email = (req) => String(req.body?.email || '').trim().toLowerCase().slice(0, 254);
const user = (req) => req.user.id;

module.exports = {
  // Sign-in is limited per email, because many students can share one college IP.
  signIn: () => limiter(15, 10, email, 'Too many attempts for this email. Try again in 15 minutes.'),
  authByIp: () => limiter(15, 200, null, 'Too many attempts from this network. Try again in 15 minutes.'),
  password: () => limiter(15, 10, user, 'Too many attempts. Try again in 15 minutes.'),
  save: () => limiter(15, 900, user, 'Saving too often. Try again in a few minutes.'),
  ai: () => limiter(24 * 60, 30, user, 'You have used today\'s 30 AI breakdowns. You can still write steps yourself.')
};
