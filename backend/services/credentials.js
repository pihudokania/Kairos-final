// Password hashing and sign-in tokens, using only Node's built-in crypto.
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

async function checkPassword(password, stored) {
  const [salt, key] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  return crypto.timingSafeEqual(await scrypt(password, salt, 64), key);
}

const newToken = () => crypto.randomBytes(32).toString('base64url');

// Only this hash is stored, so a leaked database cannot be used to sign in.
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

module.exports = { hashPassword, checkPassword, newToken, hashToken };
