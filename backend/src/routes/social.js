import { Router } from 'express';
import { Favorite, Match, Profile, Reel, Story, blockedSet } from '../models.js';
import { deletePhoto, isOurMedia } from '../upload.js';
import { emitAdmin, emitAll, emitTo } from '../presence.js';
import { notifyUser } from '../notify.js';
import { bad, needProfile, wrap } from './common.js';

const router = Router();
const mini = (p) => ({ email: p.email, name: p.name, photo: p.photos?.[0]?.url || null, verified: p.verification?.status === 'approved' });
const storyDTO = (s, me) => ({
  id: String(s._id),
  kind: s.kind,
  url: s.media.url,
  caption: s.caption,
  createdAt: s.createdAt,
  expiresAt: s.expiresAt,
  seen: s.views.includes(me),
  ...(s.email === me ? { viewCount: s.views.length } : {}),
});

// ---------- Stories (24h) — visible to my matches and people who favourited me ----------
router.get(
  '/stories',
  needProfile,
  wrap(async (req, res) => {
    const me = req.me;
    const [matches, favs, blocked] = await Promise.all([
      Match.find({ $or: [{ a: me }, { b: me }] }).lean(),
      Favorite.find({ owner: me }).lean(),
      blockedSet(me),
    ]);
    const circle = new Set([...matches.map((m) => (m.a === me ? m.b : m.a)), ...favs.map((f) => f.target)]);
    blocked.forEach((b) => circle.delete(b));
    const stories = await Story.find({ email: { $in: [me, ...circle] }, expiresAt: { $gt: new Date() } }).sort({ createdAt: 1 }).lean();
    const people = new Map((await Profile.find({ email: { $in: [...new Set(stories.map((s) => s.email))] }, banned: false }).lean()).map((p) => [p.email, p]));

    const groups = new Map();
    for (const s of stories) {
      if (!people.has(s.email)) continue;
      if (!groups.has(s.email)) groups.set(s.email, { user: mini(people.get(s.email)), mine: s.email === me, stories: [] });
      groups.get(s.email).stories.push(storyDTO(s, me));
    }
    const list = [...groups.values()].map((g) => ({ ...g, allSeen: g.stories.every((s) => s.seen) }));
    // Mine first, then unseen, then most recent
    list.sort((a, b) => b.mine - a.mine || a.allSeen - b.allSeen || new Date(b.stories.at(-1).createdAt) - new Date(a.stories.at(-1).createdAt));
    res.json({ groups: list });
  })
);

router.post(
  '/stories',
  needProfile,
  wrap(async (req, res) => {
    const { kind, media, caption } = req.body || {};
    if (!media || !isOurMedia(media.url)) return bad(res, 'Upload a photo or video first');
    const count = await Story.countDocuments({ email: req.me, expiresAt: { $gt: new Date() } });
    if (count >= 20) return bad(res, 'You can have up to 20 active stories');
    const s = await Story.create({
      email: req.me,
      kind: kind === 'video' ? 'video' : 'image',
      media: { url: media.url, publicId: String(media.publicId || '') },
      caption: String(caption || '').trim().slice(0, 200),
    });
    const matches = await Match.find({ $or: [{ a: req.me }, { b: req.me }] }).lean();
    for (const m of matches) emitTo(m.a === req.me ? m.b : m.a, 'story:new', { email: req.me });
    emitAdmin('story');
    res.json({ story: storyDTO(s, req.me) });
  })
);

router.post(
  '/stories/:id/view',
  needProfile,
  wrap(async (req, res) => {
    await Story.updateOne({ _id: req.params.id, email: { $ne: req.me } }, { $addToSet: { views: req.me } }).catch(() => {});
    res.json({ ok: true });
  })
);

router.get(
  '/stories/:id/viewers',
  needProfile,
  wrap(async (req, res) => {
    const s = await Story.findOne({ _id: req.params.id, email: req.me }).lean().catch(() => null);
    if (!s) return bad(res, 'Story not found', 404);
    const people = await Profile.find({ email: { $in: s.views } }).lean();
    res.json({ viewers: people.map(mini) });
  })
);

router.delete(
  '/stories/:id',
  needProfile,
  wrap(async (req, res) => {
    const s = await Story.findOneAndDelete({ _id: req.params.id, email: req.me }).catch(() => null);
    if (!s) return bad(res, 'Story not found', 404);
    deletePhoto(s.media.publicId, s.kind === 'video' ? 'video' : 'image');
    res.json({ ok: true });
  })
);

// ---------- Reels (short public videos) ----------
const reelDTO = (r, author, me) => ({
  id: String(r._id),
  url: r.video.url,
  thumb: r.thumb,
  caption: r.caption,
  likes: r.likes.length,
  liked: r.likes.includes(me),
  views: r.views,
  createdAt: r.createdAt,
  mine: !r.official && r.email === me,
  official: !!r.official,
  author: r.official
    ? { email: '', name: 'Kindred', photo: null, verified: true, official: true, age: null, city: '' }
    : author
      ? { ...mini(author), age: author.privacy?.hideAge ? null : author.age, city: author.city }
      : null,
});

// Shuffled feed. The client picks a random `seed` each time it opens Reels and pages with `skip`.
// The same seed always gives the same order, so pages never repeat or skip a reel,
// while every new seed gives a fresh random order.
function seededShuffle(list, seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  // Avalanche, so similar seeds still give unrelated orders
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  const rand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

router.get(
  '/reels',
  needProfile,
  wrap(async (req, res) => {
    const blocked = await blockedSet(req.me);
    const seed = req.query.seed ? String(req.query.seed).slice(0, 64) : '';
    if (seed && !req.query.mine && !req.query.user) {
      const limit = Math.min(30, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const skip = Math.max(0, parseInt(req.query.skip, 10) || 0);
      const banned = await Profile.find({ banned: true }).distinct('email');
      // Only ids here (cheap even for thousands of reels); full documents just for this page
      const ids = await Reel.find({ hidden: false, email: { $nin: [...blocked, ...banned] } }, { _id: 1 }).lean();
      const order = seededShuffle(ids.map((r) => String(r._id)), seed);
      const pageIds = order.slice(skip, skip + limit);
      const docs = await Reel.find({ _id: { $in: pageIds } }).lean();
      const byId = new Map(docs.map((r) => [String(r._id), r]));
      const page = pageIds.map((id) => byId.get(id)).filter(Boolean);
      const authors = new Map((await Profile.find({ email: { $in: page.map((r) => r.email) }, banned: false }).lean()).map((p) => [p.email, p]));
      return res.json({
        reels: page.filter((r) => r.official || authors.has(r.email)).map((r) => reelDTO(r, authors.get(r.email), req.me)),
        hasMore: skip + limit < order.length,
        next: skip + limit,
        total: order.length,
      });
    }
    const filter = { hidden: false, email: { $nin: [...blocked] } };
    if (req.query.mine === 'true') filter.email = req.me;
    else if (req.query.user) filter.email = String(req.query.user).toLowerCase();
    if (req.query.before) filter.createdAt = { $lt: new Date(req.query.before) };
    const reels = await Reel.find(filter).sort({ createdAt: -1 }).limit(15).lean();
    const authors = new Map((await Profile.find({ email: { $in: reels.map((r) => r.email) }, banned: false }).lean()).map((p) => [p.email, p]));
    res.json({
      reels: reels.filter((r) => r.official || authors.has(r.email)).map((r) => reelDTO(r, authors.get(r.email), req.me)),
      hasMore: reels.length === 15,
    });
  })
);

router.post(
  '/reels',
  needProfile,
  wrap(async (req, res) => {
    const { video, thumb, caption } = req.body || {};
    if (!video || !isOurMedia(video.url)) return bad(res, 'Upload a video first');
    const r = await Reel.create({
      email: req.me,
      video: { url: video.url, publicId: String(video.publicId || '') },
      thumb: isOurMedia(thumb) ? thumb : '',
      caption: String(caption || '').trim().slice(0, 300),
    });
    emitAdmin('reel');
    emitAll('reel:new', { count: 1, by: req.me });
    res.json({ reel: reelDTO(r, req.profile.toObject(), req.me) });
  })
);

router.post(
  '/reels/:id/like',
  needProfile,
  wrap(async (req, res) => {
    const r = await Reel.findOne({ _id: req.params.id, hidden: false }).catch(() => null);
    if (!r) return bad(res, 'Reel not found', 404);
    const liked = !r.likes.includes(req.me);
    if (liked) r.likes.addToSet(req.me);
    else r.likes.pull(req.me);
    await r.save();
    if (liked && r.email && r.email !== req.me)
      notifyUser(r.email, { type: 'reel', title: `${req.profile.name} liked your reel`, body: r.caption || 'Tap to see who', data: { email: req.me } });
    res.json({ liked, likes: r.likes.length });
  })
);

router.post(
  '/reels/:id/view',
  needProfile,
  wrap(async (req, res) => {
    await Reel.updateOne({ _id: req.params.id }, { $inc: { views: 1 } }).catch(() => {});
    res.json({ ok: true });
  })
);

router.delete(
  '/reels/:id',
  needProfile,
  wrap(async (req, res) => {
    const r = await Reel.findOneAndDelete({ _id: req.params.id, email: req.me }).catch(() => null);
    if (!r) return bad(res, 'Reel not found', 404);
    deletePhoto(r.video.publicId, 'video');
    res.json({ ok: true });
  })
);

export default router;
