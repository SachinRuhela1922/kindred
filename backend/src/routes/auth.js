import { Router } from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { Account } from '../models.js';
import { isEmail, normEmail } from '../models.js';
import {
  bearer,
  burnPasswordCheck,
  createSession,
  hashPassword,
  passwordProblem,
  requireUser,
  revokeSession,
  verifyPassword,
} from '../auth.js';

const router = Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Phones reach us through the Expo dev proxy (all from 127.0.0.1), so limit per IP *and* per email.
const keyByIpAndEmail = (req) => `${ipKeyGenerator(req.ip || '')}|${normEmail(req.body?.email)}`;
const limiter = (limit, windowMinutes) =>
  rateLimit({
    windowMs: windowMinutes * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: keyByIpAndEmail,
    message: { error: 'Too many attempts. Please try again later.' },
  });
const loginLimit = limiter(10, 15); // 10 password attempts / 15 min per email+IP
const signupLimit = limiter(10, 60); // 10 signups / hour per email+IP

const emailFrom = (req) => {
  const e = normEmail(req.body?.email);
  return isEmail(e) ? e : null;
};
const ua = (req) => req.get('user-agent') || '';

// ---------- Signup: email + password → logged in right away (no email code) ----------
router.post(
  '/signup',
  signupLimit,
  wrap(async (req, res) => {
    const email = emailFrom(req);
    if (!email) return res.status(400).json({ error: 'Enter a valid email' });
    const pwErr = passwordProblem(req.body?.password);
    if (pwErr) return res.status(400).json({ error: pwErr });

    const existing = await Account.findOne({ email });
    if (existing?.emailVerified) return res.status(409).json({ error: 'This email is already registered. Please log in.' });

    const passwordHash = await hashPassword(req.body.password);
    // An old signup that never finished the (removed) email code step is simply taken over
    await Account.findOneAndUpdate({ email }, { $set: { passwordHash, emailVerified: true } }, { upsert: true });
    res.json({ token: await createSession(email, ua(req)), email });
  })
);

// ---------- Login: email + password ----------
router.post(
  '/login',
  loginLimit,
  wrap(async (req, res) => {
    const email = emailFrom(req);
    const password = String(req.body?.password || '');
    const acc = email ? await Account.findOne({ email }) : null;
    const ok = acc ? await verifyPassword(password, acc.passwordHash) : (await burnPasswordCheck(password), false);
    if (!ok) return res.status(401).json({ error: 'Incorrect email or password' });
    if (!acc.emailVerified) {
      acc.emailVerified = true;
      await acc.save();
    }
    res.json({ token: await createSession(email, ua(req)), email });
  })
);

// ---------- Logged-in helpers ----------
router.post(
  '/logout',
  wrap(async (req, res) => {
    await revokeSession(bearer(req));
    res.json({ ok: true });
  })
);

router.post(
  '/push-token',
  requireUser,
  wrap(async (req, res) => {
    const token = String(req.body?.token || '');
    if (!/^Expo(nent)?PushToken\[[\w-]+\]$/.test(token)) return res.status(400).json({ error: 'Invalid push token' });
    await Account.updateOne({ email: req.me }, { $addToSet: { pushTokens: token } });
    res.json({ ok: true });
  })
);

router.delete(
  '/push-token',
  requireUser,
  wrap(async (req, res) => {
    await Account.updateOne({ email: req.me }, { $pull: { pushTokens: String(req.body?.token || '') } });
    res.json({ ok: true });
  })
);

export default router;
