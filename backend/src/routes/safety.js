import { Router } from 'express';
import { Block, Favorite, Profile, REPORT_REASONS, Report, isEmail, normEmail, publicProfile } from '../models.js';
import { emitAdmin, isOnline } from '../presence.js';
import { unmatch } from './swipe.js';
import { bad, needProfile, wrap } from './common.js';

const router = Router();

async function listProfiles(emails, viewer) {
  const people = await Profile.find({ email: { $in: emails }, banned: false }).lean();
  const by = new Map(people.map((p) => [p.email, p]));
  return emails.filter((e) => by.has(e)).map((e) => publicProfile(by.get(e), viewer, { online: isOnline(e) }));
}

// ---------- Favourites ----------
router.get(
  '/favorites',
  needProfile,
  wrap(async (req, res) => {
    const favs = await Favorite.find({ owner: req.me }).sort({ createdAt: -1 }).lean();
    res.json({ profiles: await listProfiles(favs.map((f) => f.target), req.profile) });
  })
);

router.post(
  '/favorites',
  needProfile,
  wrap(async (req, res) => {
    const target = normEmail(req.body?.email);
    if (!isEmail(target) || target === req.me) return bad(res, 'Invalid user');
    if (!(await Profile.exists({ email: target }))) return bad(res, 'Profile not found', 404);
    await Favorite.updateOne({ owner: req.me, target }, { $setOnInsert: { owner: req.me, target } }, { upsert: true });
    res.json({ favorite: true });
  })
);

router.delete(
  '/favorites/:email',
  needProfile,
  wrap(async (req, res) => {
    await Favorite.deleteOne({ owner: req.me, target: normEmail(req.params.email) });
    res.json({ favorite: false });
  })
);

// ---------- Blocking ----------
router.get(
  '/blocks',
  needProfile,
  wrap(async (req, res) => {
    const rows = await Block.find({ from: req.me }).sort({ createdAt: -1 }).lean();
    const people = await Profile.find({ email: { $in: rows.map((r) => r.to) } }, { email: 1, name: 1, photos: { $slice: 1 } }).lean();
    const by = new Map(people.map((p) => [p.email, p]));
    res.json({
      blocked: rows.map((r) => ({ email: r.to, name: by.get(r.to)?.name || r.to, photo: by.get(r.to)?.photos?.[0]?.url || null, at: r.createdAt })),
    });
  })
);

async function block(me, other) {
  await Block.updateOne({ from: me, to: other }, { $setOnInsert: { from: me, to: other } }, { upsert: true });
  await Favorite.deleteMany({ $or: [{ owner: me, target: other }, { owner: other, target: me }] });
  await unmatch(me, other);
}

router.post(
  '/blocks',
  needProfile,
  wrap(async (req, res) => {
    const other = normEmail(req.body?.email);
    if (!isEmail(other) || other === req.me) return bad(res, 'Invalid user');
    await block(req.me, other);
    res.json({ ok: true });
  })
);

router.delete(
  '/blocks/:email',
  needProfile,
  wrap(async (req, res) => {
    await Block.deleteOne({ from: req.me, to: normEmail(req.params.email) });
    res.json({ ok: true });
  })
);

// ---------- Reporting ----------
router.get('/report-reasons', (_req, res) => res.json({ reasons: REPORT_REASONS }));

router.post(
  '/reports',
  needProfile,
  wrap(async (req, res) => {
    const other = normEmail(req.body?.email);
    const reason = req.body?.reason;
    if (!isEmail(other) || other === req.me) return bad(res, 'Invalid user');
    if (!REPORT_REASONS.includes(reason)) return bad(res, 'Choose a reason');
    const recent = await Report.exists({ from: req.me, to: other, createdAt: { $gt: new Date(Date.now() - 24 * 3600_000) } });
    if (recent) return bad(res, 'You already reported this person today. Our team is on it.', 429);
    await Report.create({ from: req.me, to: other, reason, details: String(req.body?.details || '').trim().slice(0, 1000) });
    if (req.body?.block) await block(req.me, other);
    emitAdmin('report', { to: other });
    res.json({ ok: true });
  })
);

export default router;
