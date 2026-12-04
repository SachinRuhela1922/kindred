import { Router } from 'express';
import {
  Account,
  Call,
  Like,
  Match,
  Message,
  Notification,
  Profile,
  ProfileView,
  Reel,
  Report,
  Session,
  Story,
  Ticket,
  messageDTO,
  normEmail,
  publicProfile,
} from '../models.js';
import { csvUpload, exportCsv, importCsv, sampleCsv } from '../csv.js';
import { adminLogin, adminLogout, requireAdmin } from '../adminAuth.js';
import { deletePhoto, storeVideo, storeVideoFromLink, videoUpload } from '../upload.js';
import { kickUser } from '../realtime.js';
import { emitAdmin, emitAll, emitTo, online } from '../presence.js';
import { notifyUser } from '../notify.js';
import { deleteUserEverywhere, wrap } from './common.js';

const router = Router();
const dayAgo = () => new Date(Date.now() - 24 * 3600 * 1000);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- Auth ----------
let failed = 0;
let lockedUntil = 0;
router.post('/login', (req, res) => {
  if (Date.now() < lockedUntil) return res.status(429).json({ error: 'Too many wrong attempts, try again in a minute' });
  const token = adminLogin(String(req.body?.password || ''));
  if (!token) {
    if (++failed >= 5) {
      lockedUntil = Date.now() + 60_000;
      failed = 0;
    }
    return res.status(401).json({ error: 'Wrong password' });
  }
  failed = 0;
  res.json({ token });
});

router.use(requireAdmin);

router.post('/logout', (req, res) => {
  adminLogout(req.get('x-admin-token'));
  res.json({ ok: true });
});

/** Name + first photo for a list of emails. */
async function namesFor(emails) {
  const people = await Profile.find({ email: { $in: [...new Set(emails)] } }, { email: 1, name: 1, photos: { $slice: 1 } }).lean();
  return new Map(people.map((p) => [p.email, { name: p.name, photo: p.photos?.[0]?.url || null }]));
}

// ---------- Overview ----------
router.get(
  '/stats',
  wrap(async (_req, res) => {
    const d = dayAgo();
    const [users, banned, newUsers, likes, superLikes, matches, matchesToday, messages, messagesToday, genders, openReports, pendingVerifications, openTickets, activeStories, reels, calls] =
      await Promise.all([
        Profile.countDocuments(),
        Profile.countDocuments({ banned: true }),
        Profile.countDocuments({ createdAt: { $gte: d } }),
        Like.countDocuments(),
        Like.countDocuments({ super: true }),
        Match.countDocuments(),
        Match.countDocuments({ createdAt: { $gte: d } }),
        Message.countDocuments(),
        Message.countDocuments({ createdAt: { $gte: d } }),
        Profile.aggregate([{ $group: { _id: '$gender', n: { $sum: 1 } } }]),
        Report.countDocuments({ status: 'open' }),
        Profile.countDocuments({ 'verification.status': 'pending' }),
        Ticket.countDocuments({ status: 'open' }),
        Story.countDocuments({ expiresAt: { $gt: new Date() } }),
        Reel.countDocuments({ hidden: false }),
        Call.countDocuments(),
      ]);
    res.json({
      users,
      banned,
      newUsers,
      online: online.size,
      likes,
      superLikes,
      matches,
      matchesToday,
      messages,
      messagesToday,
      genders: Object.fromEntries(genders.map((g) => [g._id, g.n])),
      openReports,
      pendingVerifications,
      openTickets,
      activeStories,
      reels,
      calls,
    });
  })
);

router.get(
  '/activity',
  wrap(async (_req, res) => {
    const [users, matches, msgs, reports] = await Promise.all([
      Profile.find({}, { email: 1, name: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(15).lean(),
      Match.find().sort({ createdAt: -1 }).limit(15).lean(),
      Message.find({ type: { $ne: 'call' } }).sort({ createdAt: -1 }).limit(15).lean(),
      Report.find().sort({ createdAt: -1 }).limit(10).lean(),
    ]);
    const items = [
      ...users.map((u) => ({ type: 'user', at: u.createdAt, text: `${u.name} (${u.email}) joined` })),
      ...matches.map((m) => ({ type: 'match', at: m.createdAt, text: `${m.a} and ${m.b} matched` })),
      ...msgs.map((m) => ({ type: 'message', at: m.createdAt, text: `${m.from} → ${m.to}: ${m.type === 'image' ? '📷 photo' : m.text.slice(0, 80)}` })),
      ...reports.map((r) => ({ type: 'report', at: r.createdAt, text: `${r.from} reported ${r.to} (${r.reason})` })),
    ]
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .slice(0, 40);
    res.json({ items });
  })
);

// Daily series for charts
router.get(
  '/analytics',
  wrap(async (req, res) => {
    const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (days - 1));
    const perDay = (Model, field = 'createdAt', match = {}) =>
      Model.aggregate([
        { $match: { [field]: { $gte: since }, ...match } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$' + field } }, n: { $sum: 1 } } },
      ]);
    const [signups, likes, matches, messages, reels, verified, lookingFor] = await Promise.all([
      perDay(Profile),
      perDay(Like),
      perDay(Match),
      perDay(Message),
      perDay(Reel),
      Profile.countDocuments({ 'verification.status': 'approved' }),
      Profile.aggregate([{ $group: { _id: '$lookingFor', n: { $sum: 1 } } }]),
    ]);
    const fill = (rows) => {
      const m = new Map(rows.map((r) => [r._id, r.n]));
      return Array.from({ length: days }, (_, i) => {
        const d = new Date(since);
        d.setDate(since.getDate() + i);
        const key = d.toISOString().slice(0, 10);
        return { day: key, n: m.get(key) || 0 };
      });
    };
    const total = await Profile.countDocuments();
    res.json({
      days,
      signups: fill(signups),
      likes: fill(likes),
      matches: fill(matches),
      messages: fill(messages),
      reels: fill(reels),
      lookingFor: Object.fromEntries(lookingFor.map((p) => [p._id || 'not set', p.n])),
      verifiedShare: total ? Math.round((verified / total) * 100) : 0,
    });
  })
);

// ---------- Users ----------
router.get(
  '/users',
  wrap(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const filter = {};
    if (q) {
      const rx = new RegExp(esc(q), 'i');
      filter.$or = [{ email: rx }, { name: rx }, { city: rx }];
    }
    if (req.query.status === 'banned') filter.banned = true;
    if (req.query.status === 'active') filter.banned = false;
    if (req.query.status === 'verified') filter['verification.status'] = 'approved';

    const users = await Profile.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    const emails = users.map((u) => u.email);
    const [matchAgg, msgAgg, reportAgg, accounts] = await Promise.all([
      Match.aggregate([
        { $match: { $or: [{ a: { $in: emails } }, { b: { $in: emails } }] } },
        { $project: { people: ['$a', '$b'] } },
        { $unwind: '$people' },
        { $group: { _id: '$people', n: { $sum: 1 } } },
      ]),
      Message.aggregate([{ $match: { from: { $in: emails } } }, { $group: { _id: '$from', n: { $sum: 1 } } }]),
      Report.aggregate([{ $match: { to: { $in: emails } } }, { $group: { _id: '$to', n: { $sum: 1 } } }]),
      Account.find({ email: { $in: emails }, emailVerified: true }, { email: 1 }).lean(),
    ]);
    const verifiedSet = new Set(accounts.map((a) => a.email));
    const by = (agg) => new Map(agg.map((x) => [x._id, x.n]));
    const [matchesBy, msgsBy, reportsBy] = [by(matchAgg), by(msgAgg), by(reportAgg)];

    res.json({
      users: users.map((u) => ({
        ...publicProfile(u),
        banned: u.banned,
        emailVerified: verifiedSet.has(u.email),
        online: online.has(u.email),
        matches: matchesBy.get(u.email) || 0,
        messagesSent: msgsBy.get(u.email) || 0,
        reports: reportsBy.get(u.email) || 0,
      })),
    });
  })
);

router.get(
  '/users/:email',
  wrap(async (req, res) => {
    const email = normEmail(req.params.email);
    const u = await Profile.findOne({ email }).lean();
    if (!u) return res.status(404).json({ error: 'User not found' });
    const [likesOut, likesIn, matches, msgCount, acc, reports, views] = await Promise.all([
      Like.countDocuments({ from: email }),
      Like.countDocuments({ to: email }),
      Match.find({ $or: [{ a: email }, { b: email }] }).sort({ createdAt: -1 }).lean(),
      Message.countDocuments({ $or: [{ from: email }, { to: email }] }),
      Account.findOne({ email }, { emailVerified: 1, lastLoginAt: 1 }).lean(),
      Report.find({ to: email }).sort({ createdAt: -1 }).lean(),
      ProfileView.countDocuments({ viewed: email }),
    ]);
    res.json({
      user: {
        ...publicProfile(u),
        banned: u.banned,
        online: online.has(email),
        updatedAt: u.updatedAt,
        emailVerified: !!acc?.emailVerified,
        hasAccount: !!acc,
        lastLoginAt: acc?.lastLoginAt || null,
        verificationStatus: u.verification?.status || 'none',
        privacy: u.privacy,
      },
      stats: { likesOut, likesIn, matches: matches.length, messages: msgCount, views },
      matches: matches.map((m) => ({ with: m.a === email ? m.b : m.a, at: m.createdAt })),
      reports: reports.map((r) => ({ id: String(r._id), from: r.from, reason: r.reason, details: r.details, status: r.status, at: r.createdAt })),
    });
  })
);

router.patch(
  '/users/:email',
  wrap(async (req, res) => {
    const email = normEmail(req.params.email);
    const set = {};
    if (req.body?.banned != null) set.banned = !!req.body.banned;
    if (req.body?.verified != null) set['verification.status'] = req.body.verified ? 'approved' : 'none';
    const u = await Profile.findOneAndUpdate({ email }, { $set: set }, { new: true });
    if (!u) return res.status(404).json({ error: 'User not found' });
    if (set.banned) {
      await Session.deleteMany({ email });
      await kickUser(email, 'banned');
    }
    emitAdmin('user:update', { email });
    res.json({ ok: true, banned: u.banned, verified: u.verification?.status === 'approved' });
  })
);

router.delete(
  '/users/:email',
  wrap(async (req, res) => {
    const email = normEmail(req.params.email);
    const u = await deleteUserEverywhere(email);
    if (!u) return res.status(404).json({ error: 'User not found' });
    await kickUser(email, 'deleted');
    emitAdmin('user:delete', { email });
    res.json({ ok: true });
  })
);

// ---------- Likes & matches ----------
router.get(
  '/matches',
  wrap(async (req, res) => {
    const kind = req.query.kind === 'likes' ? 'likes' : 'matches';
    if (kind === 'likes') {
      const likes = await Like.find().sort({ createdAt: -1 }).limit(500).lean();
      const names = await namesFor(likes.flatMap((l) => [l.from, l.to]));
      return res.json({ items: likes.map((l) => ({ id: String(l._id), from: l.from, to: l.to, super: l.super, fromInfo: names.get(l.from) || null, toInfo: names.get(l.to) || null, at: l.createdAt })) });
    }
    const matches = await Match.find().sort({ createdAt: -1 }).limit(500).lean();
    const names = await namesFor(matches.flatMap((m) => [m.a, m.b]));
    res.json({ items: matches.map((m) => ({ id: String(m._id), from: m.a, to: m.b, fromInfo: names.get(m.a) || null, toInfo: names.get(m.b) || null, at: m.createdAt, lastMessageAt: m.lastMessageAt || null })) });
  })
);

// ---------- Conversations ----------
router.get(
  '/conversations',
  wrap(async (_req, res) => {
    const convs = await Message.aggregate([
      { $addFields: { a: { $cond: [{ $lt: ['$from', '$to'] }, '$from', '$to'] }, b: { $cond: [{ $lt: ['$from', '$to'] }, '$to', '$from'] } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: { a: '$a', b: '$b' }, count: { $sum: 1 }, last: { $first: '$$ROOT' } } },
      { $sort: { 'last.createdAt': -1 } },
      { $limit: 500 },
    ]);
    const names = await namesFor(convs.flatMap((c) => [c._id.a, c._id.b]));
    res.json({
      conversations: convs.map((c) => ({
        a: c._id.a,
        b: c._id.b,
        aName: names.get(c._id.a)?.name || null,
        bName: names.get(c._id.b)?.name || null,
        count: c.count,
        last: messageDTO(c.last),
      })),
    });
  })
);

router.get(
  '/messages',
  wrap(async (req, res) => {
    const a = normEmail(req.query.a);
    const b = normEmail(req.query.b);
    const msgs = await Message.find({ $or: [{ from: a, to: b }, { from: b, to: a }] }).sort({ createdAt: 1 }).limit(2000).lean();
    res.json({ messages: msgs.map(messageDTO) });
  })
);

router.delete(
  '/messages/:id',
  wrap(async (req, res) => {
    const m = await Message.findByIdAndDelete(req.params.id).catch(() => null);
    if (!m) return res.status(404).json({ error: 'Message not found' });
    if (m.media?.publicId) deletePhoto(m.media.publicId);
    emitAdmin('message:delete', { id: req.params.id });
    res.json({ ok: true });
  })
);

// ---------- Reports (moderation queue) ----------
router.get(
  '/reports',
  wrap(async (req, res) => {
    const filter = ['open', 'actioned', 'dismissed'].includes(req.query.status) ? { status: req.query.status } : {};
    const reports = await Report.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    const names = await namesFor(reports.flatMap((r) => [r.from, r.to]));
    const counts = new Map((await Report.aggregate([{ $group: { _id: '$to', n: { $sum: 1 } } }])).map((x) => [x._id, x.n]));
    const bannedSet = new Set((await Profile.find({ email: { $in: reports.map((r) => r.to) }, banned: true }, { email: 1 }).lean()).map((p) => p.email));
    res.json({
      reports: reports.map((r) => ({
        id: String(r._id),
        from: r.from,
        to: r.to,
        fromInfo: names.get(r.from) || null,
        toInfo: names.get(r.to) || null,
        reason: r.reason,
        details: r.details,
        status: r.status,
        adminNote: r.adminNote,
        totalAgainst: counts.get(r.to) || 0,
        targetBanned: bannedSet.has(r.to),
        at: r.createdAt,
      })),
    });
  })
);

router.patch(
  '/reports/:id',
  wrap(async (req, res) => {
    const { status, note, ban } = req.body || {};
    const r = await Report.findById(req.params.id).catch(() => null);
    if (!r) return res.status(404).json({ error: 'Report not found' });
    if (['open', 'actioned', 'dismissed'].includes(status)) r.status = status;
    if (note != null) r.adminNote = String(note).slice(0, 500);
    await r.save();
    if (ban) {
      await Profile.updateOne({ email: r.to }, { banned: true });
      await Session.deleteMany({ email: r.to });
      await kickUser(r.to, 'banned');
      await Report.updateMany({ to: r.to, status: 'open' }, { status: 'actioned', adminNote: 'User banned' });
    }
    if (r.status === 'actioned')
      notifyUser(r.from, { type: 'system', title: 'Thanks for your report', body: 'We reviewed it and took action. Thanks for keeping Kindred safe.' });
    emitAdmin('report');
    res.json({ ok: true });
  })
);

// ---------- Photo verification queue ----------
router.get(
  '/verifications',
  wrap(async (req, res) => {
    const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
    const people = await Profile.find({ 'verification.status': status }).sort({ 'verification.at': -1 }).limit(200).lean();
    res.json({
      items: people.map((p) => ({ email: p.email, name: p.name, age: p.age, photos: p.photos.map((x) => x.url), selfie: p.verification?.selfie?.url || null, note: p.verification?.note || '', at: p.verification?.at })),
    });
  })
);

router.post(
  '/verifications/:email',
  wrap(async (req, res) => {
    const email = normEmail(req.params.email);
    const approve = !!req.body?.approve;
    const note = String(req.body?.note || '').slice(0, 300);
    const p = await Profile.findOneAndUpdate(
      { email, 'verification.status': 'pending' },
      { $set: { 'verification.status': approve ? 'approved' : 'rejected', 'verification.note': note } },
      { new: true }
    );
    if (!p) return res.status(404).json({ error: 'No pending verification for this user' });
    notifyUser(email, {
      type: 'verification',
      title: approve ? 'You are verified ✅' : 'Verification not approved',
      body: approve ? 'Your profile now shows the verified badge.' : note || 'Your selfie did not match your photos. Please try again.',
    });
    emitTo(email, 'profile:refresh', {});
    emitAdmin('verification');
    res.json({ ok: true });
  })
);

// ---------- Content moderation: stories & reels ----------
router.get(
  '/content',
  wrap(async (req, res) => {
    const kind = req.query.kind === 'stories' ? 'stories' : 'reels';
    if (kind === 'stories') {
      const stories = await Story.find({ expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).limit(300).lean();
      const names = await namesFor(stories.map((s) => s.email));
      return res.json({ items: stories.map((s) => ({ id: String(s._id), email: s.email, name: names.get(s.email)?.name, kind: s.kind, url: s.media.url, caption: s.caption, views: s.views.length, at: s.createdAt })) });
    }
    const reels = await Reel.find().sort({ createdAt: -1 }).limit(300).lean();
    const names = await namesFor(reels.map((r) => r.email));
    res.json({
      items: reels.map((r) => ({
        id: String(r._id),
        email: r.email,
        name: r.official ? 'Kindred (official)' : names.get(r.email)?.name,
        official: !!r.official,
        source: r.source || '',
        kind: 'video',
        url: r.video.url,
        thumb: r.thumb,
        caption: r.caption,
        views: r.views,
        likes: r.likes.length,
        hidden: r.hidden,
        at: r.createdAt,
      })),
    });
  })
);

router.delete(
  '/content/:kind/:id',
  wrap(async (req, res) => {
    const Model = req.params.kind === 'stories' ? Story : Reel;
    const doc = await Model.findByIdAndDelete(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Not found' });
    if (Model === Story) deletePhoto(doc.media.publicId, doc.kind === 'video' ? 'video' : 'image');
    else deletePhoto(doc.video.publicId, 'video');
    if (doc.email) notifyUser(doc.email, { type: 'system', title: 'Content removed', body: `One of your ${Model === Story ? 'stories' : 'reels'} was removed for breaking our community guidelines.` });
    emitAdmin('content');
    res.json({ ok: true });
  })
);

router.patch(
  '/content/reels/:id',
  wrap(async (req, res) => {
    await Reel.updateOne({ _id: req.params.id }, { hidden: !!req.body?.hidden }).catch(() => null);
    emitAdmin('content');
    res.json({ ok: true });
  })
);

// ---------- Official reels posted by the admin ----------
// 1) upload a file → { url, publicId, thumb }   2) POST /reels with that video or with links
router.post('/reels/upload', (req, res) => {
  videoUpload(req, res, async (err) => {
    try {
      if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Video is too large (max 80 MB)' : err.message });
      if (!req.file) return res.status(400).json({ error: 'No video received' });
      res.json(await storeVideo(req.file, 'admin'));
    } catch (e) {
      res.status(500).json({ error: e.message || 'Upload failed' });
    }
  });
});

router.post(
  '/reels',
  wrap(async (req, res) => {
    const caption = String(req.body?.caption || '').trim().slice(0, 300);
    const created = [];
    const failed = [];
    const make = async (video, source = '') => {
      const r = await Reel.create({ email: '', official: true, source, video: { url: video.url, publicId: video.publicId || '' }, thumb: video.thumb || '', caption });
      created.push({ id: String(r._id), url: r.video.url, thumb: r.thumb });
    };
    const v = req.body?.video;
    if (v?.url) {
      if (!/^(https:\/\/res\.cloudinary\.com\/|\/uploads\/)/.test(v.url)) return res.status(400).json({ error: 'Upload the video first' });
      await make(v);
    }
    const links = [...new Set((Array.isArray(req.body?.links) ? req.body.links : String(req.body?.links || '').split(/\s+/)).map((l) => String(l).trim()).filter(Boolean))].slice(0, 10);
    for (const link of links) {
      try {
        await make(await storeVideoFromLink(link), link);
      } catch (e) {
        failed.push({ link, error: e.message });
      }
    }
    if (!created.length && !failed.length) return res.status(400).json({ error: 'Add a video link or upload a video' });
    if (created.length) {
      emitAll('reel:new', { count: created.length });
      emitAdmin('content');
    }
    res.status(created.length ? 200 : 400).json({ created, failed, error: created.length ? undefined : failed[0]?.error });
  })
);

router.patch(
  '/reels/:id',
  wrap(async (req, res) => {
    const caption = String(req.body?.caption ?? '').trim().slice(0, 300);
    const r = await Reel.findByIdAndUpdate(req.params.id, { caption }, { new: true }).catch(() => null);
    if (!r) return res.status(404).json({ error: 'Reel not found' });
    emitAdmin('content');
    res.json({ ok: true });
  })
);

// ---------- Support & feedback inbox ----------
router.get(
  '/tickets',
  wrap(async (req, res) => {
    const filter = {};
    if (['support', 'feedback'].includes(req.query.kind)) filter.kind = req.query.kind;
    if (['open', 'answered', 'closed'].includes(req.query.status)) filter.status = req.query.status;
    const tickets = await Ticket.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    const names = await namesFor(tickets.map((t) => t.email));
    const ratings = await Ticket.aggregate([{ $match: { kind: 'feedback', rating: { $ne: null } } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
    res.json({
      avgRating: ratings[0] ? Math.round(ratings[0].avg * 10) / 10 : null,
      ratingCount: ratings[0]?.n || 0,
      tickets: tickets.map((t) => ({ id: String(t._id), email: t.email, name: names.get(t.email)?.name || null, kind: t.kind, subject: t.subject, message: t.message, rating: t.rating, status: t.status, reply: t.reply, at: t.createdAt })),
    });
  })
);

router.post(
  '/tickets/:id/reply',
  wrap(async (req, res) => {
    const reply = String(req.body?.reply || '').trim().slice(0, 2000);
    const t = await Ticket.findById(req.params.id).catch(() => null);
    if (!t) return res.status(404).json({ error: 'Ticket not found' });
    if (reply) {
      t.reply = reply;
      t.repliedAt = new Date();
      t.status = 'answered';
    }
    if (['open', 'answered', 'closed'].includes(req.body?.status)) t.status = req.body.status;
    await t.save();
    if (reply) notifyUser(t.email, { type: 'support', title: 'Kindred Support replied', body: reply.slice(0, 140), data: { ticketId: String(t._id) } });
    emitAdmin('ticket');
    res.json({ ok: true });
  })
);

// ---------- Announcement to every user ----------
router.post(
  '/broadcast',
  wrap(async (req, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 80);
    const body = String(req.body?.body || '').trim().slice(0, 300);
    if (!title) return res.status(400).json({ error: 'Add a title' });
    const people = await Profile.find({ banned: false }, { email: 1 }).lean();
    await Notification.insertMany(people.map((p) => ({ email: p.email, type: 'system', title, body })));
    for (const p of people) emitTo(p.email, 'notify', { type: 'system', title, body, at: new Date() });
    res.json({ ok: true, sent: people.length });
  })
);

// ---------- CSV import / export ----------
const sendCsv = (res, name, csv) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(csv);
};

router.get('/csv/sample', (_req, res) => sendCsv(res, 'kindred-sample.csv', sampleCsv()));

router.get(
  '/csv/export',
  wrap(async (_req, res) => sendCsv(res, `kindred-users-${new Date().toISOString().slice(0, 10)}.csv`, await exportCsv()))
);

router.post('/csv/import', (req, res, next) =>
  csvUpload(req, res, async (err) => {
    try {
      if (err) return res.status(400).json({ error: err.message });
      if (!req.file) return res.status(400).json({ error: 'Choose a CSV file' });
      const mode = req.body?.mode === 'upsert' ? 'upsert' : 'create';
      const dryRun = req.body?.dryRun === 'true';
      const result = await importCsv(req.file.buffer.toString('utf8'), { mode, dryRun });
      if (result.error) return res.status(400).json(result);
      if (!dryRun && (result.created || result.updated)) emitAdmin('user:import', { created: result.created, updated: result.updated });
      res.json(result);
    } catch (e) {
      next(e);
    }
  })
);

export default router;
