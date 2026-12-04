import { Account, Block, Call, Favorite, Like, Match, Message, Notification, Pass, Profile, ProfileView, Reel, Report, Session, Story, Ticket } from '../models.js';
import { deletePhoto } from '../upload.js';

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const needProfile = (req, res, next) =>
  req.profile ? next() : res.status(409).json({ error: 'Create your profile first', code: 'NO_PROFILE' });

export const bad = (res, error, status = 400) => res.status(status).json({ error });

/** Removes a user and everything they own (account deletion and admin delete). */
export async function deleteUserEverywhere(email) {
  const p = await Profile.findOneAndDelete({ email });
  const [stories, reels] = await Promise.all([Story.find({ email }).lean(), Reel.find({ email }).lean()]);
  const either = { $or: [{ from: email }, { to: email }] };
  await Promise.all([
    Like.deleteMany(either),
    Pass.deleteMany(either),
    Match.deleteMany({ $or: [{ a: email }, { b: email }] }),
    Message.deleteMany(either),
    Call.deleteMany(either),
    Block.deleteMany(either),
    Favorite.deleteMany({ $or: [{ owner: email }, { target: email }] }),
    ProfileView.deleteMany({ $or: [{ viewer: email }, { viewed: email }] }),
    Story.deleteMany({ email }),
    Reel.deleteMany({ email }),
    Notification.deleteMany({ email }),
    Report.updateMany({ to: email, status: 'open' }, { status: 'actioned', adminNote: 'User deleted' }),
    Ticket.deleteMany({ email }),
    Account.deleteOne({ email }),
    Session.deleteMany({ email }),
  ]);
  for (const ph of p?.photos || []) deletePhoto(ph.publicId);
  if (p?.verification?.selfie?.publicId) deletePhoto(p.verification.selfie.publicId);
  for (const s of stories) deletePhoto(s.media?.publicId, s.kind === 'video' ? 'video' : 'image');
  for (const r of reels) deletePhoto(r.video?.publicId, 'video');
  return p;
}
