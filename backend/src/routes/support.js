import { Router } from 'express';
import { Ticket } from '../models.js';
import { emitAdmin } from '../presence.js';
import { bad, wrap } from './common.js';

const router = Router();
const dto = (t) => ({ id: String(t._id), kind: t.kind, subject: t.subject, message: t.message, rating: t.rating, status: t.status, reply: t.reply, repliedAt: t.repliedAt, at: t.createdAt });

// Support requests and app feedback both land in the admin "Support" inbox
router.post(
  '/tickets',
  wrap(async (req, res) => {
    const kind = req.body?.kind === 'feedback' ? 'feedback' : 'support';
    const message = String(req.body?.message || '').trim().slice(0, 2000);
    const subject = String(req.body?.subject || '').trim().slice(0, 120);
    const rating = kind === 'feedback' ? Math.max(1, Math.min(5, Number(req.body?.rating) || 0)) || null : null;
    if (message.length < 5) return bad(res, 'Please write a little more so we can help');
    if (kind === 'support' && !subject) return bad(res, 'Add a subject');
    const open = await Ticket.countDocuments({ email: req.me, status: 'open' });
    if (open >= 10) return bad(res, 'You have too many open requests. We will reply soon.', 429);
    const t = await Ticket.create({ email: req.me, kind, subject, message, rating });
    emitAdmin('ticket');
    res.json({ ticket: dto(t) });
  })
);

router.get(
  '/tickets',
  wrap(async (req, res) => {
    const tickets = await Ticket.find({ email: req.me }).sort({ createdAt: -1 }).limit(50).lean();
    res.json({ tickets: tickets.map(dto) });
  })
);

export default router;
