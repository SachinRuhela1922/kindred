import { Router } from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { Account } from '../models.js';
import { isEmail, normEmail } from '../models.js';
import {
  bearer,
  burnPasswordCheck,
  checkOtp,
  createSession,
  hashPassword,
  issueOtp,
  knownEmail,
  otpCooldown,
  passwordProblem,
  requireUser,
  revokeAllSessions,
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
const otpLimit = limiter(10, 15); // OTP checks (each OTP also has its own 5-attempt cap)
const sendLimit = limiter(5, 60); // max 5 OTP emails / hour per email+IP

const emailFrom = (req) => {
  const e = normEmail(req.body?.email);
  return isEmail(e) ? e : null;
};
const ua = (req) => req.get('user-agent') || '';

/** Sends an OTP unless one was sent in the last minute. Returns seconds to wait (0 = sent now). */
async function sendOtpIfAllowed(email, purpose) {
  const wait = await otpCooldown(email, purpose);
  if (wait === 0) await issueOtp(email, purpose);
  return wait;
}

// ---------- Signup: email + password → OTP on email ----------
router.post(
  '/signup',
  sendLimit,
  wrap(async (req, res) => {
    const email = emailFrom(req);
    if (!email) return res.status(400).json({ error: 'Enter a valid email' });
    const pwErr = passwordProblem(req.body?.password);
    if (pwErr) return res.status(400).json({ error: pwErr });

    const existing = await Account.findOne({ email });
    if (existing?.emailVerified) return res.status(409).json({ error: 'This email is already registered. Please log in.' });

    const passwordHash = await hashPassword(req.body.password);
    if (existing) {
      existing.passwordHash = passwordHash; // unverified signup retried: latest password wins
      await existing.save();
    } else {
      await Account.create({ email, passwordHash });
    }
    await sendOtpIfAllowed(email, 'verify');
    res.json({ ok: true, next: 'verify', email });
  })
);

// ---------- Verify email with OTP → logged in ----------
router.post(
  '/verify',
  otpLimit,
  wrap(async (req, res) => {
    const email = emailFrom(req);
    if (!email) return res.status(400).json({ error: 'Enter a valid email' });
    const acc = await Account.findOne({ email });
    if (!acc) return res.status(400).json({ error: 'Please sign up first' });
    const err = await checkOtp(email, 'verify', String(req.body?.code || '').trim());
    if (err) return res.status(400).json({ error: err });
    acc.emailVerified = true;
    await acc.save();
    res.json({ token: await createSession(email, ua(req)), email });
  })
);

// ---------- Login: email + password (verified accounts only) ----------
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
      await sendOtpIfAllowed(email, 'verify');
      return res.status(403).json({ error: 'Your email is not verified yet. We sent you a new code.', code: 'NEED_VERIFY', email });
    }
    res.json({ token: await createSession(email, ua(req)), email });
  })
);

// ---------- Resend OTP ----------
router.post(
  '/resend',
  sendLimit,
  wrap(async (req, res) => {
    const email = emailFrom(req);
    const purpose = req.body?.purpose === 'reset' ? 'reset' : 'verify';
    if (!email) return res.status(400).json({ error: 'Enter a valid email' });
    // Same answer whether or not the email exists (no account enumeration)
    const eligible = purpose === 'reset' ? await knownEmail(email) : !!(await Account.exists({ email, emailVerified: false }));
    if (eligible) {
      const wait = await sendOtpIfAllowed(email, purpose);
      if (wait) return res.status(429).json({ error: `You can request a new code in ${wait}s`, retryAfter: wait });
    }
    res.json({ ok: true });
  })
);

// ---------- Forgot password → OTP → new password ----------
router.post(
  '/forgot',
  sendLimit,
  wrap(async (req, res) => {
    const email = emailFrom(req);
    if (!email) return res.status(400).json({ error: 'Enter a valid email' });
    if (await knownEmail(email)) {
      await sendOtpIfAllowed(email, 'reset');
    }
    res.json({ ok: true, next: 'reset', email }); // generic: never reveals if the email exists
  })
);

router.post(
  '/reset',
  otpLimit,
  wrap(async (req, res) => {
    const email = emailFrom(req);
    if (!email) return res.status(400).json({ error: 'Enter a valid email' });
    const pwErr = passwordProblem(req.body?.password);
    if (pwErr) return res.status(400).json({ error: pwErr });
    const err = await checkOtp(email, 'reset', String(req.body?.code || '').trim());
    if (err) return res.status(400).json({ error: err });

    const passwordHash = await hashPassword(req.body.password);
    // OTP proves inbox ownership → account is verified. Creates the account for admin-imported profiles.
    await Account.findOneAndUpdate({ email }, { $set: { passwordHash, emailVerified: true } }, { upsert: true });
    await revokeAllSessions(email); // log out every other device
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
