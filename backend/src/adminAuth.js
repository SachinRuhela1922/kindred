import crypto from 'node:crypto';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12h
const tokens = new Map(); // token -> expiresAt

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function adminLogin(password) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !safeEqual(password, expected)) return null;
  const token = crypto.randomBytes(32).toString('hex');
  tokens.set(token, Date.now() + TOKEN_TTL_MS);
  return token;
}

export function isAdminToken(token) {
  const exp = tokens.get(token);
  if (!exp) return false;
  if (exp < Date.now()) {
    tokens.delete(token);
    return false;
  }
  return true;
}

export const adminLogout = (token) => tokens.delete(token);

export function requireAdmin(req, res, next) {
  if (isAdminToken(req.get('x-admin-token'))) return next();
  res.status(401).json({ error: 'Admin login required' });
}
