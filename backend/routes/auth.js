const express = require('express');
const { HttpError, wrap } = require('../middleware/errors');
const limits = require('../middleware/limits');
const requireUser = require('../middleware/requireUser');
const { hashPassword, checkPassword, newToken, hashToken } = require('../services/credentials');

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readEmail(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL.test(email)) throw new HttpError(400, 'Enter a valid email address.');
  return email;
}

function readNewPassword(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 200) {
    throw new HttpError(400, 'Use a password of at least 8 characters.');
  }
  return value;
}

module.exports = ({ store, ai }) => {
  const router = express.Router();
  const signedIn = requireUser(store);
  const byIp = limits.authByIp();
  const passwordLimit = limits.password();
  const profile = (user) => ({ id: user.id, email: user.email, ai: Boolean(ai) });
  // Checked when the email is unknown, so both cases take the same time.
  const decoy = hashPassword('no account has this password');

  async function openSession(user) {
    const token = newToken();
    await store.addSession(user.id, hashToken(token), new Date(Date.now() + THIRTY_DAYS));
    return { success: true, token, user: profile(user) };
  }

  async function confirmPassword(user, password) {
    if (typeof password !== 'string' || password.length > 200 || !(await checkPassword(password, user.passwordHash))) {
      throw new HttpError(403, 'That password is not right.');
    }
  }

  router.post('/register', byIp, wrap(async (req, res) => {
    const email = readEmail(req.body);
    const passwordHash = await hashPassword(readNewPassword(req.body.password));
    const user = await store.createUser(email, passwordHash);
    if (!user) throw new HttpError(409, 'This email already has an account. Sign in instead.');
    res.status(201).json(await openSession(user));
  }));

  router.post('/login', byIp, limits.signIn(), wrap(async (req, res) => {
    const email = readEmail(req.body);
    const password = typeof req.body.password === 'string' ? req.body.password.slice(0, 201) : '';
    const user = await store.findUserByEmail(email);
    const matches = await checkPassword(password, user ? user.passwordHash : await decoy);
    if (!user || !matches) throw new HttpError(401, 'The email or password is not right.');
    res.json(await openSession(user));
  }));

  router.get('/me', signedIn, (req, res) => res.json({ success: true, user: profile(req.user) }));

  router.post('/logout', signedIn, wrap(async (req, res) => {
    await store.removeSession(req.tokenHash);
    res.json({ success: true });
  }));

  // Changing the password signs out every other device.
  router.post('/password', signedIn, passwordLimit, wrap(async (req, res) => {
    const next = readNewPassword(req.body?.next);
    await confirmPassword(req.user, req.body.current);
    await store.setPassword(req.user.id, await hashPassword(next));
    await store.removeSessions(req.user.id);
    res.json(await openSession(req.user));
  }));

  router.post('/delete-account', signedIn, passwordLimit, wrap(async (req, res) => {
    await confirmPassword(req.user, req.body?.password);
    await store.deleteUser(req.user.id);
    res.json({ success: true });
  }));

  return router;
};
