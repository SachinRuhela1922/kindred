import { Router } from 'express';
import { Favorite, LOOKING_FOR, Like, Match, Pass, Profile, ProfileView, blockedSet, compatibility, distanceKm, isBoosted, normEmail, publicProfile } from '../models.js';
import { isOnline } from '../presence.js';
import { bad, needProfile, wrap } from './common.js';

const router = Router();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Gender filter both ways: who I want to see, and who wants to see me. */
function genderFilter(me) {
  const f = {};
  if (me.interestedIn !== 'everyone') f.gender = me.interestedIn;
  f.interestedIn = me.gender === 'other' ? 'everyone' : { $in: [me.gender, 'everyone'] };
  return f;
}

/** People hidden from me in discovery: me, anyone I liked, matches, blocks. (Passed people come back, see below.) */
async function seenSet(me) {
  const [likes, matches, blocked] = await Promise.all([
    Like.find({ from: me }, { to: 1 }).lean(),
    Match.find({ $or: [{ a: me }, { b: me }] }, { a: 1, b: 1 }).lean(),
    blockedSet(me),
  ]);
  const s = new Set([me, ...blocked]);
  likes.forEach((l) => s.add(l.to));
  matches.forEach((m) => s.add(m.a === me ? m.b : m.a));
  return s;
}

/** Incognito users are only visible to people they liked. */
const visibleTo = (me, likedMe) => ({
  'privacy.paused': { $ne: true },
  $or: [{ 'privacy.incognito': { $ne: true } }, { email: { $in: [...likedMe] } }],
});

router.get(
  '/discover',
  needProfile,
  wrap(async (req, res) => {
    const me = req.profile;
    const q = req.query;
    const ageMin = Math.max(18, Number(q.ageMin) || me.prefs?.ageMin || 18);
    const ageMax = Math.min(100, Number(q.ageMax) || me.prefs?.ageMax || 60);
    const maxKm = Number(q.distance) || me.prefs?.maxDistanceKm || 100;
    const verifiedOnly = q.verifiedOnly != null ? q.verifiedOnly === 'true' : !!me.prefs?.verifiedOnly;

    const [hide, likesToMe, passes] = await Promise.all([
      seenSet(me.email),
      Like.find({ to: me.email }, { from: 1, super: 1 }).lean(),
      Pass.find({ from: me.email }, { to: 1 }).lean(),
    ]);
    const passed = new Set(passes.map((p) => p.to));
    const likedMe = new Set(likesToMe.map((l) => l.from));
    const superMe = new Set(likesToMe.filter((l) => l.super).map((l) => l.from));

    const filter = {
      banned: false,
      email: { $nin: [...hide] },
      age: { $gte: ageMin, $lte: ageMax },
      ...genderFilter(me),
      ...visibleTo(me, likedMe),
    };
    if (verifiedOnly) filter['verification.status'] = 'approved';
    if (q.interest) filter.interests = new RegExp('^' + esc(String(q.interest).slice(0, 30)) + '$', 'i');
    if (LOOKING_FOR.includes(q.lookingFor)) filter.lookingFor = q.lookingFor;

    let people = await Profile.find(filter).sort({ boostUntil: -1, lastSeen: -1 }).limit(400).lean();
    // Distance filter only applies when both of us shared a location
    people = people.filter((p) => {
      const d = distanceKm(me, p);
      return d == null || d <= maxKm;
    });
    if (q.onlineOnly === 'true') people = people.filter((p) => isOnline(p.email));

    const scored = people.map((p) => {
      const { score, shared } = compatibility(me, p);
      return {
        p,
        again: passed.has(p.email),
        // A random part reshuffles the deck on every refresh; passed people are fully random
        rank: passed.has(p.email) ? Math.random() : (isBoosted(p) ? 1000 : 0) + (superMe.has(p.email) ? 500 : 0) + score + (isOnline(p.email) ? 5 : 0) + Math.random() * 30,
        extra: { compatibility: score, sharedInterests: shared, online: isOnline(p.email) && p.privacy?.showOnline !== false, superLikedYou: superMe.has(p.email), boosted: isBoosted(p) },
      };
    });
    // New people first, then the ones passed earlier
    scored.sort((a, b) => a.again - b.again || b.rank - a.rank);
    res.json({ profiles: scored.slice(0, 60).map((x) => publicProfile(x.p, me, x.extra)) });
  })
);

router.get(
  '/search',
  needProfile,
  wrap(async (req, res) => {
    const me = req.profile;
    const text = String(req.query.q || '').trim().slice(0, 40);
    if (text.length < 2) return res.json({ results: [] });
    const rx = new RegExp(esc(text), 'i');
    const [blocked, likesToMe] = await Promise.all([blockedSet(me.email), Like.find({ to: me.email }, { from: 1 }).lean()]);
    const likedMe = new Set(likesToMe.map((l) => l.from));
    const people = await Profile.find({
      banned: false,
      email: { $nin: [me.email, ...blocked] },
      $and: [{ $or: [{ name: rx }, { city: rx }, { interests: rx }, { jobTitle: rx }, { school: rx }] }, visibleTo(me, likedMe)],
    })
      .limit(40)
      .lean();
    res.json({
      results: people.map((p) => publicProfile(p, me, { compatibility: compatibility(me, p).score, online: isOnline(p.email) && p.privacy?.showOnline !== false })),
    });
  })
);

/** Relationship between me and another user, for the profile screen buttons. */
export async function relation(me, other) {
  const [mine, theirs, match, fav, pass] = await Promise.all([
    Like.findOne({ from: me, to: other }).lean(),
    Like.findOne({ from: other, to: me }).lean(),
    Match.exists({ $or: [{ a: me, b: other }, { a: other, b: me }] }),
    Favorite.exists({ owner: me, target: other }),
    Pass.exists({ from: me, to: other }),
  ]);
  return {
    status: match ? 'matched' : mine ? 'liked' : pass ? 'passed' : 'none',
    superLikedYou: !!theirs?.super,
    youSuperLiked: !!mine?.super,
    favorite: !!fav,
  };
}

router.get(
  '/profiles/:email',
  needProfile,
  wrap(async (req, res) => {
    const other = normEmail(req.params.email);
    const blocked = await blockedSet(req.me);
    if (blocked.has(other)) return bad(res, 'Profile not found', 404);
    const p = await Profile.findOne({ email: other, banned: false }).lean();
    if (!p) return bad(res, 'Profile not found', 404);

    // Count a profile view at most once every 6 hours per viewer (powers the "who viewed you" analytics)
    if (other !== req.me && !req.profile.privacy?.incognito) {
      const recent = await ProfileView.exists({ viewer: req.me, viewed: other, at: { $gt: new Date(Date.now() - 6 * 3600_000) } });
      if (!recent) ProfileView.create({ viewer: req.me, viewed: other }).catch(() => {});
    }
    const { score, shared } = compatibility(req.profile, p);
    res.json({
      profile: publicProfile(p, req.profile, { compatibility: score, sharedInterests: shared, online: isOnline(other) && p.privacy?.showOnline !== false }),
      relation: await relation(req.me, other),
    });
  })
);

export default router;
