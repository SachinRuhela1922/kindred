import { Router } from 'express';
import { Like, Match, Message, Pass, Profile, ProfileView, publicProfile } from '../models.js';
import { needProfile, wrap } from './common.js';

const router = Router();

/** Group documents by day into a fixed-length series (oldest → newest). */
function series(docs, field, days) {
  const out = [];
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  const counts = new Map();
  for (const d of docs) {
    const key = new Date(d[field]).toISOString().slice(0, 10);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (let i = 0; i < days; i++) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const key = day.toISOString().slice(0, 10);
    out.push({ day: key, n: counts.get(key) || 0 });
  }
  return out;
}

router.get(
  '/insights',
  needProfile,
  wrap(async (req, res) => {
    const me = req.me;
    const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const since = new Date(Date.now() - days * 86400_000);
    const [views, likesIn, likesOut, passesOut, matches, sent, received] = await Promise.all([
      ProfileView.find({ viewed: me, at: { $gte: since } }, { viewer: 1, at: 1 }).lean(),
      Like.find({ to: me, createdAt: { $gte: since } }, { from: 1, super: 1, createdAt: 1 }).lean(),
      Like.countDocuments({ from: me, createdAt: { $gte: since } }),
      Pass.countDocuments({ from: me, createdAt: { $gte: since } }),
      Match.find({ $or: [{ a: me }, { b: me }], createdAt: { $gte: since } }, { createdAt: 1 }).lean(),
      Message.countDocuments({ from: me, createdAt: { $gte: since } }),
      Message.countDocuments({ to: me, createdAt: { $gte: since } }),
    ]);

    // Recent viewers
    const recentViewerEmails = [...new Set(views.sort((a, b) => b.at - a.at).map((v) => v.viewer))].slice(0, 12);
    const viewers = (await Profile.find({ email: { $in: recentViewerEmails }, banned: false }).lean()).map((p) => publicProfile(p, req.profile));

    const swipes = likesOut + passesOut;
    const p = req.profile;
    const completeness = [p.photos.length >= 3, !!p.bio, (p.interests || []).length >= 3, !!p.jobTitle, !!p.lookingFor, (p.prompts || []).length > 0, p.verification?.status === 'approved', !!p.location?.coordinates?.length];
    const tips = [];
    if (p.photos.length < 3) tips.push('Add at least 3 photos — profiles with more photos get more likes.');
    if (!p.bio) tips.push('Write a short bio so people have something to start a chat with.');
    if ((p.prompts || []).length === 0) tips.push('Answer a prompt to show your personality.');
    if (p.verification?.status !== 'approved') tips.push('Verify your profile to earn the blue badge and build trust.');
    if (!p.location?.coordinates?.length) tips.push('Turn on location so people near you can find you.');

    res.json({
      days,
      totals: {
        views: views.length,
        uniqueViewers: new Set(views.map((v) => v.viewer)).size,
        likesReceived: likesIn.length,
        superLikesReceived: likesIn.filter((l) => l.super).length,
        matches: matches.length,
        messagesSent: sent,
        messagesReceived: received,
        likesGiven: likesOut,
        swipes,
        likeRate: swipes ? Math.round((likesOut / swipes) * 100) : 0,
      },
      series: {
        views: series(views, 'at', days),
        likes: series(likesIn, 'createdAt', days),
        matches: series(matches, 'createdAt', days),
      },
      viewers,
      profileStrength: Math.round((completeness.filter(Boolean).length / completeness.length) * 100),
      tips,
    });
  })
);

export default router;
