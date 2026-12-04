import mongoose from 'mongoose';

const { Schema } = mongoose;
const media = new Schema({ url: { type: String, required: true }, publicId: { type: String, default: '' } }, { _id: false });

// ---------- Profile ----------
const promptSchema = new Schema({ q: { type: String, maxlength: 80 }, a: { type: String, maxlength: 200 } }, { _id: false });

export const LOOKING_FOR = ['long-term', 'short-term', 'new-friends', 'figuring-out'];

const profileSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    age: { type: Number, required: true, min: 18, max: 100 },
    gender: { type: String, enum: ['male', 'female', 'other'], required: true },
    interestedIn: { type: String, enum: ['male', 'female', 'everyone'], default: 'everyone' },
    city: { type: String, trim: true, maxlength: 60, default: '' },
    bio: { type: String, trim: true, maxlength: 500, default: '' },
    interests: { type: [String], default: [] },
    photos: { type: [media], default: [] },
    jobTitle: { type: String, trim: true, maxlength: 60, default: '' },
    company: { type: String, trim: true, maxlength: 60, default: '' },
    school: { type: String, trim: true, maxlength: 80, default: '' },
    height: { type: Number, min: 120, max: 230, default: null },
    lookingFor: { type: String, enum: [...LOOKING_FOR, ''], default: '' },
    prompts: { type: [promptSchema], default: [] },

    // [lng, lat] — set from the phone's GPS or the browser
    location: { type: { type: String, enum: ['Point'] }, coordinates: { type: [Number], default: undefined } },
    locationUpdatedAt: Date,

    prefs: {
      ageMin: { type: Number, default: 18 },
      ageMax: { type: Number, default: 60 },
      maxDistanceKm: { type: Number, default: 100 },
      verifiedOnly: { type: Boolean, default: false },
    },
    privacy: {
      hideAge: { type: Boolean, default: false },
      hideDistance: { type: Boolean, default: false },
      showOnline: { type: Boolean, default: true },
      readReceipts: { type: Boolean, default: true },
      incognito: { type: Boolean, default: false }, // only people I liked can see me
      paused: { type: Boolean, default: false }, // hidden from discovery entirely
    },
    notifPrefs: {
      messages: { type: Boolean, default: true },
      matches: { type: Boolean, default: true },
      likes: { type: Boolean, default: true },
      calls: { type: Boolean, default: true },
    },

    verification: {
      status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: 'none' },
      selfie: { type: media, default: undefined },
      note: { type: String, default: '' },
      at: Date,
    },

    boostUntil: Date,
    quota: {
      day: { type: String, default: '' }, // YYYY-MM-DD the counters belong to
      likes: { type: Number, default: 0 },
      supers: { type: Number, default: 0 },
    },

    banned: { type: Boolean, default: false },
    lastSeen: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// ---------- Swipes & matches ----------
const likeSchema = new Schema(
  { from: { type: String, required: true, index: true }, to: { type: String, required: true, index: true }, super: { type: Boolean, default: false } },
  { timestamps: true }
);
likeSchema.index({ from: 1, to: 1 }, { unique: true });

const passSchema = new Schema(
  {
    from: { type: String, required: true, index: true },
    to: { type: String, required: true },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 30 * 86400_000) }, // passed profiles come back after 30 days
  },
  { timestamps: true }
);
passSchema.index({ from: 1, to: 1 }, { unique: true });
passSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const matchSchema = new Schema(
  { a: { type: String, required: true, index: true }, b: { type: String, required: true, index: true }, lastMessageAt: Date },
  { timestamps: true }
);
matchSchema.index({ a: 1, b: 1 }, { unique: true });

// Legacy request→accept model; kept only so old data can be migrated
const requestSchema = new Schema(
  { from: String, to: String, status: { type: String, enum: ['pending', 'accepted', 'rejected'] } },
  { timestamps: true }
);

// ---------- Chat & calls ----------
const messageSchema = new Schema(
  {
    from: { type: String, required: true, index: true },
    to: { type: String, required: true, index: true },
    type: { type: String, enum: ['text', 'image', 'call'], default: 'text' },
    text: { type: String, maxlength: 2000, default: '' },
    media: { type: media, default: undefined },
    call: { kind: String, status: String, duration: Number },
    readAt: { type: Date, default: null },
    clientId: { type: String, default: undefined }, // set by the sending app, so a resend after a dropped connection isn't saved twice
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
messageSchema.index({ to: 1, from: 1, readAt: 1 });
messageSchema.index({ from: 1, clientId: 1 }, { sparse: true });

const callSchema = new Schema(
  {
    from: { type: String, required: true, index: true },
    to: { type: String, required: true, index: true },
    kind: { type: String, enum: ['audio', 'video'], required: true },
    status: { type: String, enum: ['ringing', 'answered', 'missed', 'rejected', 'ended', 'failed'], default: 'ringing' },
    answeredAt: Date,
    endedAt: Date,
  },
  { timestamps: true }
);

// ---------- Social ----------
const storySchema = new Schema(
  {
    email: { type: String, required: true, index: true },
    kind: { type: String, enum: ['image', 'video'], default: 'image' },
    media: { type: media, required: true },
    caption: { type: String, maxlength: 200, default: '' },
    views: { type: [String], default: [] },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 3600_000) },
  },
  { timestamps: true }
);
storySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const reelSchema = new Schema(
  {
    email: { type: String, default: '', index: true }, // '' for official reels posted by the admin
    official: { type: Boolean, default: false },
    source: { type: String, default: '' }, // original link the admin pasted
    video: { type: media, required: true },
    thumb: { type: String, default: '' },
    caption: { type: String, maxlength: 300, default: '' },
    likes: { type: [String], default: [] },
    views: { type: Number, default: 0 },
    hidden: { type: Boolean, default: false }, // removed by moderation
  },
  { timestamps: true }
);

const favoriteSchema = new Schema({ owner: { type: String, required: true, index: true }, target: { type: String, required: true } }, { timestamps: true });
favoriteSchema.index({ owner: 1, target: 1 }, { unique: true });

const blockSchema = new Schema({ from: { type: String, required: true, index: true }, to: { type: String, required: true, index: true } }, { timestamps: true });
blockSchema.index({ from: 1, to: 1 }, { unique: true });

export const REPORT_REASONS = ['fake-profile', 'inappropriate-photos', 'harassment', 'spam-or-scam', 'underage', 'offensive-messages', 'other'];
const reportSchema = new Schema(
  {
    from: { type: String, required: true, index: true },
    to: { type: String, required: true, index: true },
    reason: { type: String, enum: REPORT_REASONS, required: true },
    details: { type: String, maxlength: 1000, default: '' },
    status: { type: String, enum: ['open', 'actioned', 'dismissed'], default: 'open', index: true },
    adminNote: { type: String, default: '' },
  },
  { timestamps: true }
);

const viewSchema = new Schema(
  {
    viewer: { type: String, required: true },
    viewed: { type: String, required: true, index: true },
    at: { type: Date, default: Date.now, expires: 90 * 86400 },
  },
  { timestamps: false }
);

// ---------- Support / notifications ----------
const ticketSchema = new Schema(
  {
    email: { type: String, required: true, index: true },
    kind: { type: String, enum: ['support', 'feedback'], required: true },
    subject: { type: String, maxlength: 120, default: '' },
    message: { type: String, maxlength: 2000, required: true },
    rating: { type: Number, min: 1, max: 5, default: null },
    status: { type: String, enum: ['open', 'answered', 'closed'], default: 'open', index: true },
    reply: { type: String, default: '' },
    repliedAt: Date,
  },
  { timestamps: true }
);

const notificationSchema = new Schema(
  {
    email: { type: String, required: true, index: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    data: { type: Schema.Types.Mixed, default: {} },
    read: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now, expires: 60 * 86400 },
  },
  { timestamps: false }
);

// ---------- Auth ----------
const accountSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true }, // scrypt$salt$hash
    emailVerified: { type: Boolean, default: false },
    pushTokens: { type: [String], default: [] }, // Expo push tokens (dev/production builds)
    lastLoginAt: Date,
  },
  { timestamps: true }
);

const sessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true }, // sha256 of the bearer token
    email: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    userAgent: { type: String, default: '' },
  },
  { timestamps: true }
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const otpSchema = new Schema(
  {
    email: { type: String, required: true, index: true },
    purpose: { type: String, enum: ['verify', 'reset'], required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Separate "dating_*" collections so the old app's data is never touched
const model = (name, schema, coll) => mongoose.model(name, schema, coll);
export const Profile = model('DatingProfile', profileSchema, 'dating_profiles');
export const Like = model('DatingLike', likeSchema, 'dating_likes');
export const Pass = model('DatingPass', passSchema, 'dating_passes');
export const Match = model('DatingMatch', matchSchema, 'dating_matches');
export const Request = model('DatingRequest', requestSchema, 'dating_requests');
export const Message = model('DatingMessage', messageSchema, 'dating_messages');
export const Call = model('DatingCall', callSchema, 'dating_calls');
export const Story = model('DatingStory', storySchema, 'dating_stories');
export const Reel = model('DatingReel', reelSchema, 'dating_reels');
export const Favorite = model('DatingFavorite', favoriteSchema, 'dating_favorites');
export const Block = model('DatingBlock', blockSchema, 'dating_blocks');
export const Report = model('DatingReport', reportSchema, 'dating_reports');
export const ProfileView = model('DatingProfileView', viewSchema, 'dating_profile_views');
export const Ticket = model('DatingTicket', ticketSchema, 'dating_tickets');
export const Notification = model('DatingNotification', notificationSchema, 'dating_notifications');
export const Account = model('DatingAccount', accountSchema, 'dating_accounts');
export const Session = model('DatingSession', sessionSchema, 'dating_sessions');
export const Otp = model('DatingOtp', otpSchema, 'dating_otps');

// ---------- Shared helpers ----------
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normEmail = (e) => String(e || '').trim().toLowerCase();
export const isEmail = (e) => EMAIL_RE.test(e) && e.length <= 254;
export const pair = (x, y) => (x < y ? { a: x, b: y } : { a: y, b: x });
export const today = () => new Date().toISOString().slice(0, 10);

export const isBoosted = (p) => !!(p?.boostUntil && new Date(p.boostUntil) > new Date());
/** Boost is free: 30 minutes, usable again 6 hours after the last one started. */
export const BOOST_MINUTES = 30;
export const BOOST_COOLDOWN_HOURS = 6;
export const boostReadyAt = (p) => {
  if (!p?.boostUntil) return null;
  const t = new Date(p.boostUntil).getTime() - BOOST_MINUTES * 60_000 + BOOST_COOLDOWN_HOURS * 3600_000;
  return t > Date.now() ? new Date(t) : null;
};

const R = 6371;
const rad = (d) => (d * Math.PI) / 180;
/** Great-circle distance in km between two profiles that both have a location, else null. */
export function distanceKm(p, q) {
  const a = p?.location?.coordinates;
  const b = q?.location?.coordinates;
  if (!a?.length || !b?.length) return null;
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** 0–100 score: shared interests, same intentions, fit with each other's age range, closeness, profile depth. */
export function compatibility(me, other) {
  let score = 30;
  const mine = new Set((me.interests || []).map((s) => s.toLowerCase()));
  const shared = (other.interests || []).filter((s) => mine.has(s.toLowerCase()));
  score += Math.min(30, shared.length * 10);
  if (me.lookingFor && me.lookingFor === other.lookingFor) score += 15;
  const fits = (p, q) => q.age >= (p.prefs?.ageMin ?? 18) && q.age <= (p.prefs?.ageMax ?? 100);
  if (fits(me, other)) score += 7;
  if (fits(other, me)) score += 8;
  const d = distanceKm(me, other);
  if (d != null) score += d < 5 ? 10 : d < 25 ? 7 : d < 100 ? 3 : 0;
  return { score: Math.min(99, score), shared };
}

/**
 * What another user may see of a profile. `viewer` is the profile looking at it (or null for self/admin).
 * Respects the owner's privacy settings.
 */
export function publicProfile(p, viewer = null, extra = {}) {
  if (!p) return p;
  const self = !viewer || viewer.email === p.email;
  const priv = p.privacy || {};
  const dist = viewer && !self && !priv.hideDistance ? distanceKm(viewer, p) : null;
  return {
    email: p.email,
    name: p.name,
    age: self || !priv.hideAge ? p.age : null,
    gender: p.gender,
    interestedIn: p.interestedIn,
    city: p.city,
    bio: p.bio,
    interests: p.interests || [],
    photos: (p.photos || []).map((ph) => ({ url: ph.url, publicId: ph.publicId })),
    jobTitle: p.jobTitle || '',
    company: p.company || '',
    school: p.school || '',
    height: p.height || null,
    lookingFor: p.lookingFor || '',
    prompts: p.prompts || [],
    verified: p.verification?.status === 'approved',
    distanceKm: dist,
    createdAt: p.createdAt,
    lastSeen: self || priv.showOnline !== false ? p.lastSeen : null,
    ...(self
      ? {
          prefs: p.prefs,
          privacy: p.privacy,
          notifPrefs: p.notifPrefs,
          verification: { status: p.verification?.status || 'none', note: p.verification?.note || '' },
          boostUntil: isBoosted(p) ? p.boostUntil : null,
          boostReadyAt: boostReadyAt(p),
          hasLocation: !!p.location?.coordinates?.length,
        }
      : {}),
    ...extra,
  };
}

export const messageDTO = (m) => ({
  id: String(m._id),
  from: m.from,
  to: m.to,
  type: m.type || 'text',
  text: m.text || '',
  media: m.media?.url ? { url: m.media.url } : null,
  call: m.call?.kind ? m.call : null,
  readAt: m.readAt || null,
  createdAt: m.createdAt,
});

export async function areMatched(x, y) {
  return !!(await Match.exists(pair(x, y)));
}

/** True if either user blocked the other. */
export async function isBlocked(x, y) {
  return !!(await Block.exists({ $or: [{ from: x, to: y }, { from: y, to: x }] }));
}

/** Emails I blocked or who blocked me. */
export async function blockedSet(me) {
  const rows = await Block.find({ $or: [{ from: me }, { to: me }] }, { from: 1, to: 1 }).lean();
  return new Set(rows.map((r) => (r.from === me ? r.to : r.from)));
}
