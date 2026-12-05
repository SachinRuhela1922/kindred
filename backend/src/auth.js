import crypto from 'node:crypto';
import { promisify } from 'node:util';
import nodemailer from 'nodemailer';
import { Account, Otp, Profile, Session } from './models.js';

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 30;
const OTP_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_SECONDS = 60;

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

/** Returns the email for a valid, unexpired session token of a verified account, else null. */
export async function emailFromToken(token) {
  if (!token || typeof token !== 'string' || token.length > 100) return null;
  const s = await Session.findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } }).lean();
  if (!s) return null;
  const acc = await Account.findOne({ email: s.email }, { emailVerified: 1 }).lean();
  return acc?.emailVerified ? s.email : null;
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

// ---------- OTP ----------
const otpHash = (email, purpose, code) =>
  crypto.createHmac('sha256', process.env.OTP_SECRET || 'dev-otp-secret').update(`${email}|${purpose}|${code}`).digest('hex');

/** Seconds the caller still has to wait before another OTP may be sent (0 = can send). */
export async function otpCooldown(email, purpose) {
  const last = await Otp.findOne({ email, purpose }).sort({ createdAt: -1 }).lean();
  if (!last) return 0;
  const wait = OTP_RESEND_SECONDS - Math.floor((Date.now() - new Date(last.createdAt)) / 1000);
  return Math.max(0, wait);
}

export async function issueOtp(email, purpose) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await Otp.deleteMany({ email, purpose });
  const otp = await Otp.create({ email, purpose, codeHash: otpHash(email, purpose, code), expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000) });
  try {
    await sendOtpMail(email, purpose, code);
  } catch (err) {
    await otp.deleteOne(); // nothing was delivered: a retry must not be blocked by the resend cooldown
    throw err;
  }
}

/** Returns null on success, or an error message. Each OTP allows limited attempts. */
export async function checkOtp(email, purpose, code) {
  const otp = await Otp.findOne({ email, purpose, expiresAt: { $gt: new Date() } });
  if (!otp) return 'This code has expired. Request a new one.';
  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    await otp.deleteOne();
    return 'Too many wrong attempts. Request a new code.';
  }
  const ok =
    /^\d{6}$/.test(String(code)) &&
    crypto.timingSafeEqual(Buffer.from(otp.codeHash, 'hex'), Buffer.from(otpHash(email, purpose, String(code)), 'hex'));
  if (!ok) {
    otp.attempts += 1;
    await otp.save();
    return `Incorrect code (${OTP_MAX_ATTEMPTS - otp.attempts} attempts left)`;
  }
  await otp.deleteOne();
  return null;
}

// ---------- Email ----------
// Render's free plan blocks SMTP ports, so production mail goes over HTTPS: a Gmail Apps Script web app
// (MAIL_SCRIPT_URL, see backend/mail-script.gs) or else Brevo (BREVO_API_KEY). SMTP is the local fallback.
const MAIL_TIMEOUT_MS = 15_000;

let transport;
function mailer() {
  if (transport !== undefined) return transport;
  transport = process.env.SMTP_HOST
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        connectionTimeout: MAIL_TIMEOUT_MS,
        greetingTimeout: MAIL_TIMEOUT_MS,
        socketTimeout: MAIL_TIMEOUT_MS,
      })
    : null;
  return transport;
}

/** "Kindred <me@site.com>" or "me@site.com" → { name, email } */
function parseSender(from) {
  const m = String(from || '').trim().match(/^"?([^"<]*?)"?\s*<([^>]+)>$/);
  return m ? { name: m[1] || 'Kindred', email: m[2].trim() } : { name: 'Kindred', email: String(from || '').trim() };
}

async function sendWithBrevo({ to, subject, text, html }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY.trim(), 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: parseSender(process.env.MAIL_FROM || process.env.SMTP_USER), to: [{ email: to }], subject, textContent: text, htmlContent: html }),
    signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

// The Apps Script relay needs no shared secret: we hand it a random one-time id, and it collects the
// mail for that id from this server (a fixed URL inside the script). Nobody else can make it send anything.
const outbox = new Map();
export function takeOutboxMail(id) {
  const mail = outbox.get(id);
  outbox.delete(id);
  return mail || null;
}

async function sendWithScript(mail) {
  const id = crypto.randomBytes(32).toString('base64url');
  outbox.set(id, mail);
  try {
    const res = await fetch(process.env.MAIL_SCRIPT_URL.trim(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
      signal: AbortSignal.timeout(MAIL_TIMEOUT_MS * 2),
    });
    // Apps Script answers 200 even for failures (and with an HTML page if access is wrong), so check the body
    const body = await res.text();
    let reply;
    try { reply = JSON.parse(body); } catch { /* not JSON */ }
    if (!res.ok || !reply?.ok) throw new Error(`Mail script ${res.status}: ${reply?.error || 'unexpected response'}`);
  } finally {
    outbox.delete(id);
  }
}

async function sendOtpMail(email, purpose, code) {
  const what = purpose === 'verify' ? 'verify your email' : 'reset your password';
  const subject = purpose === 'verify' ? `Kindred verification code: ${code}` : `Kindred password reset code: ${code}`;
  const html = `
    <div style="font-family:system-ui,Segoe UI,Roboto,sans-serif;max-width:420px;margin:auto;padding:24px;border:1px solid #eee;border-radius:16px">
      <h2 style="margin:0 0 8px;color:#e11d48">Kindred</h2>
      <p style="color:#333">Use this code to ${what}:</p>
      <div style="font-size:32px;font-weight:800;letter-spacing:8px;background:#fff1f2;color:#e11d48;padding:14px;text-align:center;border-radius:12px">${code}</div>
      <p style="color:#777;font-size:13px">This code expires in ${OTP_MINUTES} minutes. If you didn't request it, you can ignore this email. Never share this code with anyone.</p>
    </div>`;
  // Explicit dev/test switch only (never in production): print the code to the server log
  if (process.env.OTP_DEV_LOG === '1' && process.env.NODE_ENV !== 'production') {
    console.warn(`[otp] DEV_LOG code for ${email} (${purpose}): ${code}`);
  }
  const https = process.env.MAIL_SCRIPT_URL ? ['Gmail script', sendWithScript] : process.env.BREVO_API_KEY ? ['Brevo', sendWithBrevo] : null;
  const t = https ? null : mailer();
  if (!https && !t) {
    if (process.env.NODE_ENV === 'production') throw new Error('Email service is not configured');
    console.warn(`[otp] SMTP not configured — DEV ONLY code for ${email} (${purpose}): ${code}`);
    return;
  }
  try {
    const mail = { to: email, subject, text: `Your code to ${what}: ${code} (valid ${OTP_MINUTES} min)`, html };
    if (https) await https[1](mail);
    else await t.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, ...mail });
    console.log(`[otp] sent ${purpose} code to ${email} via ${https ? https[0] : 'SMTP'}`);
  } catch (err) {
    console.error('[otp] mail send failed:', err.message);
    throw Object.assign(new Error('Could not send the code email. Please try again shortly.'), { status: 503, expose: true });
  }
}

/** True if this email may reset a password: has an account, or a profile an admin imported. */
export async function knownEmail(email) {
  return !!((await Account.exists({ email })) || (await Profile.exists({ email })));
}
