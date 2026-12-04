import { Router } from 'express';
import { Call, Message, Notification, Profile, areMatched, isEmail, messageDTO, normEmail } from '../models.js';
import { bad, needProfile, wrap } from './common.js';

const router = Router();

router.get(
  '/messages',
  needProfile,
  wrap(async (req, res) => {
    const other = normEmail(req.query.with);
    if (!isEmail(other)) return bad(res, 'Invalid email');
    if (!(await areMatched(req.me, other))) return bad(res, 'You can only chat after you match', 403);
    const filter = { $or: [{ from: req.me, to: other }, { from: other, to: req.me }] };
    if (req.query.before) filter.createdAt = { $lt: new Date(req.query.before) };
    const msgs = await Message.find(filter).sort({ createdAt: -1 }).limit(60).lean();
    const otherP = await Profile.findOne({ email: other }, { 'privacy.readReceipts': 1 }).lean();
    const showReceipts = otherP?.privacy?.readReceipts !== false;
    res.json({
      messages: msgs.reverse().map((m) => {
        const dto = messageDTO(m);
        if (m.from === req.me && !showReceipts) dto.readAt = null;
        return dto;
      }),
      hasMore: msgs.length === 60,
    });
  })
);

router.get(
  '/calls',
  needProfile,
  wrap(async (req, res) => {
    const calls = await Call.find({ $or: [{ from: req.me }, { to: req.me }] }).sort({ createdAt: -1 }).limit(100).lean();
    const others = [...new Set(calls.map((c) => (c.from === req.me ? c.to : c.from)))];
    const people = new Map((await Profile.find({ email: { $in: others } }, { email: 1, name: 1, photos: { $slice: 1 } }).lean()).map((p) => [p.email, p]));
    res.json({
      calls: calls.map((c) => {
        const other = c.from === req.me ? c.to : c.from;
        const p = people.get(other);
        return {
          id: String(c._id),
          kind: c.kind,
          status: c.status,
          outgoing: c.from === req.me,
          with: { email: other, name: p?.name || 'Deleted user', photo: p?.photos?.[0]?.url || null },
          at: c.createdAt,
          duration: c.answeredAt && c.endedAt ? Math.round((new Date(c.endedAt) - new Date(c.answeredAt)) / 1000) : 0,
        };
      }),
    });
  })
);

// ---------- Notification centre ----------
router.get(
  '/notifications',
  wrap(async (req, res) => {
    const items = await Notification.find({ email: req.me }).sort({ createdAt: -1 }).limit(100).lean();
    res.json({
      unread: items.filter((n) => !n.read).length,
      items: items.map((n) => ({ id: String(n._id), type: n.type, title: n.title, body: n.body, data: n.data, read: n.read, at: n.createdAt })),
    });
  })
);

router.post(
  '/notifications/read',
  wrap(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 200) : null;
    await Notification.updateMany({ email: req.me, read: false, ...(ids ? { _id: { $in: ids } } : {}) }, { read: true }).catch(() => {});
    res.json({ ok: true });
  })
);

router.delete(
  '/notifications',
  wrap(async (req, res) => {
    await Notification.deleteMany({ email: req.me });
    res.json({ ok: true });
  })
);

export default router;
