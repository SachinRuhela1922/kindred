import { Router } from 'express';
import { Like, Match, Message, Pass, Profile, blockedSet, isBlocked, isEmail, messageDTO, normEmail, pair, publicProfile, today } from '../models.js';
import { emitAdmin, emitTo, isOnline } from '../presence.js';
import { notifyUser } from '../notify.js';
import { bad, needProfile, wrap } from './common.js';

const router = Router();

// Everything is free: unlimited likes, a few Super Likes a day so they stay special
export const SUPERS_PER_DAY = 5;

function quotaOf(p) {
  const q = p.quota?.day === today() ? p.quota : { likes: 0, supers: 0 };
  return { likesLeft: null, supersLeft: Math.max(0, SUPERS_PER_DAY - q.supers) };
}

router.get('/quota', needProfile, (req, res) => res.json(quotaOf(req.profile)));

async function createMatch(x, y) {
  try {
    await Match.create(pair(x, y));
  } catch (err) {
    if (err.code === 11000) return false; // already matched
    throw err;
  }
  const [px, py] = await Promise.all([Profile.findOne({ email: x }).lean(), Profile.findOne({ email: y }).lean()]);
  for (const [who, other, whoP] of [[x, py, px], [y, px, py]]) {
    emitTo(who, 'match:new', { profile: publicProfile(other, whoP) });
    notifyUser(who, { type: 'match', title: "It's a match! 🎉", body: `You and ${other.name} liked each other`, data: { email: other.email } });
  }
  emitAdmin('match', { a: x, b: y });
  return true;
}

router.post(
  '/swipe',
  needProfile,
  wrap(async (req, res) => {
    const me = req.profile;
    const to = normEmail(req.body?.to);
    const action = req.body?.action;
    if (!['like', 'pass', 'super'].includes(action)) return bad(res, 'Invalid action');
    if (!isEmail(to) || to === me.email) return bad(res, 'Invalid user');
    const target = await Profile.findOne({ email: to, banned: false }).lean();
    if (!target || (await isBlocked(me.email, to))) return bad(res, 'Profile not found', 404);

    if (action === 'pass') {
      await Pass.updateOne({ from: me.email, to }, { $set: { expiresAt: new Date(Date.now() + 30 * 86400_000) } }, { upsert: true });
      return res.json({ matched: false, quota: quotaOf(me) });
    }

    // Quota: reset counters on a new day, then check
    if (me.quota?.day !== today()) me.quota = { day: today(), likes: 0, supers: 0 };
    const q = quotaOf(me);
    const already = await Like.findOne({ from: me.email, to }).lean();
    const isSuper = action === 'super';
    if (!already || (isSuper && !already.super)) {
      if (isSuper && q.supersLeft <= 0)
        return res.status(429).json({ error: `You've used your ${SUPERS_PER_DAY} Super Likes for today — more tomorrow!`, code: 'NO_SUPERLIKES', quota: q });
      if (isSuper) me.quota.supers += 1;
      else me.quota.likes += 1;
      me.markModified('quota');
      await me.save();
    }

    await Like.updateOne({ from: me.email, to }, { $set: { super: isSuper || !!already?.super } }, { upsert: true });
    await Pass.deleteOne({ from: me.email, to });

    const theyLiked = await Like.exists({ from: to, to: me.email });
    let matched = false;
    if (theyLiked) matched = await createMatch(me.email, to);
    else if (!already) {
      if (isSuper)
        notifyUser(to, { type: 'superlike', title: `${me.name} Super Liked you ⭐`, body: 'Swipe right to match instantly', data: { email: me.email } });
      else notifyUser(to, { type: 'like', title: `${me.name} likes you 💛`, body: 'Like them back to match', data: { email: me.email } });
      emitTo(to, 'like:new', { super: isSuper, at: new Date(), profile: publicProfile(me.toObject(), target, { online: true }) });
    } else if (isSuper && !already.super) {
      notifyUser(to, { type: 'superlike', title: `${me.name} Super Liked you ⭐`, body: 'Swipe right to match instantly', data: { email: me.email } });
      emitTo(to, 'like:new', { super: true, at: new Date(), profile: publicProfile(me.toObject(), target, { online: true }) });
    }
    emitAdmin('like');
    res.json({ matched: matched || !!theyLiked, profile: theyLiked ? publicProfile(target, me) : null, quota: quotaOf(me) });
  })
);

// Undo the last swipe
router.post(
  '/rewind',
  needProfile,
  wrap(async (req, res) => {
    const [lastPass, lastLike] = await Promise.all([
      Pass.findOne({ from: req.me }).sort({ updatedAt: -1 }).lean(),
      Like.findOne({ from: req.me }).sort({ updatedAt: -1 }).lean(),
    ]);
    const last = [lastPass && { ...lastPass, kind: 'pass' }, lastLike && { ...lastLike, kind: 'like' }]
      .filter(Boolean)
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0];
    if (!last) return bad(res, 'Nothing to rewind', 404);
    if (last.kind === 'like' && (await Match.exists(pair(req.me, last.to)))) return bad(res, "You already matched — can't rewind that one", 409);
    await (last.kind === 'pass' ? Pass : Like).deleteOne({ _id: last._id });
    if (last.kind === 'like') emitTo(last.to, 'like:removed', { email: req.me });
    const p = await Profile.findOne({ email: last.to }).lean();
    res.json({ profile: p ? publicProfile(p, req.profile) : null });
  })
);

// People who liked me that I haven't swiped on yet (Super Likes first)
router.get(
  '/likes',
  needProfile,
  wrap(async (req, res) => {
    const me = req.me;
    const [likes, mine, passes, matches, blocked] = await Promise.all([
      Like.find({ to: me }).sort({ super: -1, createdAt: -1 }).limit(200).lean(),
      Like.find({ from: me }, { to: 1 }).lean(),
      Pass.find({ from: me }, { to: 1 }).lean(),
      Match.find({ $or: [{ a: me }, { b: me }] }).lean(),
      blockedSet(me),
    ]);
    const skip = new Set([...mine.map((l) => l.to), ...passes.map((p) => p.to), ...matches.map((m) => (m.a === me ? m.b : m.a)), ...blocked]);
    const pending = likes.filter((l) => !skip.has(l.from));
    const profiles = await Profile.find({ email: { $in: pending.map((l) => l.from) }, banned: false }).lean();
    const byEmail = new Map(profiles.map((p) => [p.email, p]));
    const items = pending
      .filter((l) => byEmail.has(l.from))
      .map((l) => ({ super: l.super, at: l.createdAt, profile: publicProfile(byEmail.get(l.from), req.profile, { online: isOnline(l.from) }) }))
      .sort((x, y) => Number(y.super) - Number(x.super) || new Date(y.at) - new Date(x.at));
    res.json({ count: items.length, items });
  })
);

router.get(
  '/likes/sent',
  needProfile,
  wrap(async (req, res) => {
    const likes = await Like.find({ from: req.me }).sort({ createdAt: -1 }).limit(200).lean();
    const matched = new Set((await Match.find({ $or: [{ a: req.me }, { b: req.me }] }).lean()).map((m) => (m.a === req.me ? m.b : m.a)));
    const open = likes.filter((l) => !matched.has(l.to));
    const profiles = await Profile.find({ email: { $in: open.map((l) => l.to) }, banned: false }).lean();
    const byEmail = new Map(profiles.map((p) => [p.email, p]));
    res.json({
      items: open.filter((l) => byEmail.has(l.to)).map((l) => ({ super: l.super, at: l.createdAt, profile: publicProfile(byEmail.get(l.to), req.profile) })),
    });
  })
);

// Matches + last message + unread count → the chat list
router.get(
  '/matches',
  needProfile,
  wrap(async (req, res) => {
    const me = req.me;
    const ms = await Match.find({ $or: [{ a: me }, { b: me }] }).lean();
    const blocked = await blockedSet(me);
    const others = ms.map((m) => (m.a === me ? m.b : m.a)).filter((e) => !blocked.has(e));
    const [profiles, lastMsgs, unread] = await Promise.all([
      Profile.find({ email: { $in: others }, banned: false }).lean(),
      Message.aggregate([
        { $match: { $or: [{ from: me, to: { $in: others } }, { to: me, from: { $in: others } }] } },
        { $sort: { createdAt: -1 } },
        { $group: { _id: { $cond: [{ $eq: ['$from', me] }, '$to', '$from'] }, last: { $first: '$$ROOT' } } },
      ]),
      Message.aggregate([{ $match: { to: me, from: { $in: others }, readAt: null } }, { $group: { _id: '$from', n: { $sum: 1 } } }]),
    ]);
    const lastBy = new Map(lastMsgs.map((x) => [x._id, messageDTO(x.last)]));
    const unreadBy = new Map(unread.map((x) => [x._id, x.n]));
    const matchedAt = new Map(ms.map((m) => [m.a === me ? m.b : m.a, m.createdAt]));

    const matches = profiles
      .map((p) => ({
        profile: publicProfile(p, req.profile),
        online: isOnline(p.email) && p.privacy?.showOnline !== false,
        matchedAt: matchedAt.get(p.email),
        last: lastBy.get(p.email) || null,
        unread: unreadBy.get(p.email) || 0,
      }))
      .sort((a, b) => new Date(b.last?.createdAt || b.matchedAt) - new Date(a.last?.createdAt || a.matchedAt));
    res.json({ matches });
  })
);

export async function unmatch(me, other) {
  await Promise.all([Match.deleteOne(pair(me, other)), Like.deleteMany({ $or: [{ from: me, to: other }, { from: other, to: me }] })]);
  emitTo(other, 'match:removed', { email: me });
  emitTo(me, 'match:removed', { email: other });
  emitAdmin('match', { a: me, b: other });
}

router.delete(
  '/matches/:email',
  needProfile,
  wrap(async (req, res) => {
    await unmatch(req.me, normEmail(req.params.email));
    res.json({ ok: true });
  })
);

export default router;
