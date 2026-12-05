import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { Account, Session } from './models.js';

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 30;

// ---------- Passwords (scrypt, per-user salt) ----------
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [algo, saltHex, hashHex] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// Used to make failed logins for unknown emails take as long as real ones (no user enumeration by timing)
const DUMMY_HASH = await hashPassword(crypto.randomBytes(16).toString('hex'));
export const burnPasswordCheck = (password) => verifyPassword(password, DUMMY_HASH);

export function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'Password must be at least 8 characters';
  if (pw.length > 128) return 'Password is too long';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain both letters and numbers';
  return null;
}

// ---------- Sessions (random bearer token, only its hash is stored) ----------
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function createSession(email, userAgent = '') {
  const token = crypto.randomBytes(32).toString('base64url');
  await Session.create({
    tokenHash: sha256(token),
    email,
    userAgent: String(userAgent).slice(0, 200),
    expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000),
  });
  await Account.updateOne({ email }, { lastLoginAt: new Date() });
  return token;
}

/** Returns the email for a valid, unexpired session token of an existing account, else null. */
export async function emailFromToken(token) {
  if (!token || typeof token !== 'string' || token.length > 100) return null;
  const s = await Session.findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } }).lean();
  if (!s) return null;
  return (await Account.exists({ email: s.email })) ? s.email : null;
}

export const revokeSession = (token) => Session.deleteOne({ tokenHash: sha256(String(token || '')) });
export const revokeAllSessions = (email) => Session.deleteMany({ email });

export const bearer = (req) => {
  const h = req.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};

/** Express middleware: requires a valid session; sets req.me */
export async function requireUser(req, res, next) {
  try {
    const email = await emailFromToken(bearer(req));
    if (!email) return res.status(401).json({ error: 'Login required', code: 'AUTH' });
    req.me = email;
    next();
  } catch (err) {
    next(err);
  }
}
