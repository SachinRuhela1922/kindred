import { Like, Match, Message, Pass, Request, pair } from './models.js';

/**
 * One-time move from the old request→accept model to likes/passes/matches.
 *   accepted request → match (+ a like both ways)
 *   pending request  → like from the sender
 *   rejected request → like from the sender + pass from the receiver
 * Idempotent: rows that already exist are skipped. Old requests stay untouched.
 */
export async function migrateLegacyRequests() {
  const reqs = await Request.find({}).lean();
  if (!reqs.length) return;
  if ((await Match.estimatedDocumentCount()) + (await Like.estimatedDocumentCount()) > 0) return; // already migrated

  let matches = 0;
  let likes = 0;
  const upsert = (Model, filter, extra = {}) => Model.updateOne(filter, { $setOnInsert: { ...filter, ...extra } }, { upsert: true });
  for (const r of reqs) {
    if (!r.from || !r.to) continue;
    await upsert(Like, { from: r.from, to: r.to });
    likes++;
    if (r.status === 'accepted') {
      await upsert(Like, { from: r.to, to: r.from });
      const last = await Message.findOne({ $or: [{ from: r.from, to: r.to }, { from: r.to, to: r.from }] }).sort({ createdAt: -1 }).lean();
      await upsert(Match, pair(r.from, r.to), { lastMessageAt: last?.createdAt || r.updatedAt });
      matches++;
    } else if (r.status === 'rejected') {
      await upsert(Pass, { from: r.to, to: r.from });
    }
  }
  console.log(`[migrate] moved ${reqs.length} old requests → ${likes} likes, ${matches} matches`);
}
