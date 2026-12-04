import { Server } from 'socket.io';
import { Call, Match, Message, Profile, areMatched, isBlocked, isEmail, messageDTO, normEmail, pair } from './models.js';
import { isAdminToken } from './adminAuth.js';
import { emailFromToken } from './auth.js';
import { notifyUser } from './notify.js';
import { isOurMedia } from './upload.js';
import { active, bump, emitAdmin, emitTo, online, setIo } from './presence.js';

export { emitAdmin, emitTo, online } from './presence.js';

let io;
const RING_MS = 40_000;
const ringing = new Map(); // callId -> timeout that marks the call missed

/** Broadcast presence only if the user lets others see it. */
async function broadcastPresence(email, isOn) {
  const p = await Profile.findOne({ email }, { 'privacy.showOnline': 1 }).lean();
  if (p?.privacy?.showOnline === false) return;
  io.emit('presence', { email, online: isOn });
}

async function saveCallMessage(call) {
  const duration = call.answeredAt && call.endedAt ? Math.round((call.endedAt - call.answeredAt) / 1000) : 0;
  const msg = await Message.create({ from: call.from, to: call.to, type: 'call', call: { kind: call.kind, status: call.status, duration } });
  const dto = messageDTO(msg);
  io.to('u:' + call.from).to('u:' + call.to).emit('message:new', dto);
  await Match.updateOne(pair(call.from, call.to), { lastMessageAt: new Date() });
  return dto;
}

async function finishCall(callId, status) {
  clearTimeout(ringing.get(callId));
  ringing.delete(callId);
  const call = await Call.findById(callId).catch(() => null);
  if (!call || ['missed', 'rejected', 'ended', 'failed'].includes(call.status)) return null;
  call.status = call.status === 'answered' ? 'ended' : status;
  call.endedAt = new Date();
  await call.save();
  for (const who of [call.from, call.to]) emitTo(who, 'call:ended', { callId, status: call.status });
  await saveCallMessage(call);
  if (call.status === 'missed') {
    const caller = await Profile.findOne({ email: call.from }, { name: 1 }).lean();
    notifyUser(call.to, { type: 'call', title: 'Missed call', body: `You missed a ${call.kind} call from ${caller?.name || 'a match'}`, data: { email: call.from } });
  }
  emitAdmin('call');
  return call;
}

export function initRealtime(server) {
  io = new Server(server, {
    // CLIENT_ORIGIN may list several sites, comma-separated (e.g. the Vercel URL and localhost)
    cors: { origin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean) },
    maxHttpBufferSize: 1e6,
  });
  setIo(io);

  io.use(async (socket, next) => {
    try {
      const { token, adminToken } = socket.handshake.auth || {};
      if (adminToken) {
        if (!isAdminToken(adminToken)) return next(new Error('admin auth failed'));
        socket.data.admin = true;
        return next();
      }
      const me = await emailFromToken(token);
      if (!me) return next(new Error('auth failed'));
      const p = await Profile.findOne({ email: me }, { banned: 1 }).lean();
      if (p?.banned) return next(new Error('banned'));
      socket.data.email = me;
      next();
    } catch (err) {
      next(err);
    }
  });

  io.on('connection', (socket) => {
    if (socket.data.admin) {
      socket.join('admin');
      return;
    }

    const me = socket.data.email;
    socket.join('u:' + me);
    bump(online, me, 1);
    socket.data.active = socket.handshake.auth?.active !== false;
    if (socket.data.active) bump(active, me, 1);
    if (online.get(me) === 1) {
      broadcastPresence(me, true);
      emitAdmin('presence');
    }

    // The app tells us when it goes to the background, so we know to send push notifications
    socket.on('app:state', ({ active: isActive } = {}) => {
      const now = !!isActive;
      if (now === socket.data.active) return;
      socket.data.active = now;
      bump(active, me, now ? 1 : -1);
      if (!now) Profile.updateOne({ email: me }, { lastSeen: new Date() }).catch(() => {});
    });

    socket.on('message:send', async ({ to, text, media, clientId } = {}, ack) => {
      try {
        to = normEmail(to);
        text = String(text || '').trim();
        const hasImage = media && isOurMedia(media.url);
        if (!isEmail(to)) throw new Error('Invalid recipient');
        if (!text && !hasImage) throw new Error('Message is empty');
        if (text.length > 2000) throw new Error('Message is too long');
        const sender = await Profile.findOne({ email: me }, { banned: 1, name: 1, photos: { $slice: 1 } }).lean();
        if (!sender) throw new Error('Create your profile first');
        if (sender.banned) throw new Error('Your account is suspended');
        if (!(await areMatched(me, to))) throw new Error('You can only chat after you match');
        if (await isBlocked(me, to)) throw new Error('You can no longer message this person');

        // The app resends messages written offline; one we already have is just confirmed again
        clientId = typeof clientId === 'string' && clientId ? clientId.slice(0, 40) : undefined;
        if (clientId) {
          const dup = await Message.findOne({ from: me, clientId }).lean();
          if (dup) return ack?.({ ok: true, message: { ...messageDTO(dup), fromName: sender.name, fromPhoto: sender.photos?.[0]?.url || null, clientId } });
        }

        const doc = await Message.create({
          from: me,
          to,
          type: hasImage ? 'image' : 'text',
          text,
          media: hasImage ? { url: media.url, publicId: String(media.publicId || '') } : undefined,
          clientId,
        });
        await Match.updateOne(pair(me, to), { lastMessageAt: doc.createdAt });
        const msg = { ...messageDTO(doc), fromName: sender.name, fromPhoto: sender.photos?.[0]?.url || null, clientId };
        io.to('u:' + to).to('u:' + me).emit('message:new', msg);
        emitAdmin('message', { message: msg });
        notifyUser(to, {
          type: 'message',
          title: sender.name,
          body: hasImage ? '📷 Sent you a photo' : text,
          data: { email: me },
        });
        ack?.({ ok: true, message: msg });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    // I opened the chat with `with` → their messages to me are read
    socket.on('message:read', async ({ with: other } = {}) => {
      other = normEmail(other);
      if (!isEmail(other)) return;
      const at = new Date();
      const r = await Message.updateMany({ from: other, to: me, readAt: null }, { readAt: at });
      if (!r.modifiedCount) return;
      const mine = await Profile.findOne({ email: me }, { 'privacy.readReceipts': 1 }).lean();
      if (mine?.privacy?.readReceipts !== false) emitTo(other, 'message:read', { by: me, at });
    });

    socket.on('typing', ({ to, typing } = {}) => {
      to = normEmail(to);
      if (isEmail(to)) emitTo(to, 'typing', { from: me, typing: !!typing });
    });

    // ---------- Voice / video calls (WebRTC signaling) ----------
    socket.on('call:invite', async ({ to, kind } = {}, ack) => {
      try {
        to = normEmail(to);
        kind = kind === 'video' ? 'video' : 'audio';
        if (!(await areMatched(me, to))) throw new Error('You can only call your matches');
        if (await isBlocked(me, to)) throw new Error('You can no longer call this person');
        const busy = await Call.exists({ status: { $in: ['ringing', 'answered'] }, $or: [{ from: to }, { to }], createdAt: { $gt: new Date(Date.now() - 3 * 3600_000) } });
        if (busy) throw new Error('They are on another call');
        const caller = await Profile.findOne({ email: me }).lean();
        const call = await Call.create({ from: me, to, kind });
        const callId = String(call._id);
        const payload = { callId, kind, from: { email: me, name: caller.name, photo: caller.photos?.[0]?.url || null } };
        emitTo(to, 'call:incoming', payload);
        notifyUser(to, { type: 'call', title: `Incoming ${kind} call`, body: `${caller.name} is calling you`, data: { email: me, callId, kind }, store: false });
        ringing.set(callId, setTimeout(() => finishCall(callId, 'missed'), RING_MS));
        ack?.({ ok: true, callId });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on('call:accept', async ({ callId } = {}, ack) => {
      const call = await Call.findOne({ _id: callId, to: me, status: 'ringing' }).catch(() => null);
      if (!call) return ack?.({ ok: false, error: 'This call has ended' });
      clearTimeout(ringing.get(callId));
      ringing.delete(callId);
      call.status = 'answered';
      call.answeredAt = new Date();
      await call.save();
      emitTo(call.from, 'call:accepted', { callId });
      emitTo(me, 'call:taken', { callId }); // stop ringing on my other devices
      ack?.({ ok: true });
    });

    socket.on('call:reject', async ({ callId } = {}) => {
      const call = await Call.findOne({ _id: callId, to: me }).catch(() => null);
      if (call) finishCall(callId, 'rejected');
    });

    socket.on('call:end', async ({ callId } = {}) => {
      const call = await Call.findOne({ _id: callId, $or: [{ from: me }, { to: me }] }).catch(() => null);
      if (call) finishCall(callId, call.status === 'ringing' ? (call.from === me ? 'missed' : 'rejected') : 'ended');
    });

    // SDP offers/answers and ICE candidates, relayed only between the two people on the call
    socket.on('call:signal', async ({ callId, data } = {}) => {
      const call = await Call.findOne({ _id: callId, status: { $in: ['ringing', 'answered'] }, $or: [{ from: me }, { to: me }] }, { from: 1, to: 1 }).lean().catch(() => null);
      if (!call) return;
      emitTo(call.from === me ? call.to : call.from, 'call:signal', { callId, data });
    });

    socket.on('disconnect', () => {
      bump(online, me, -1);
      if (socket.data.active) bump(active, me, -1);
      if (!online.has(me)) {
        // Lost connection entirely → end calls they were on
        Call.find({ status: { $in: ['ringing', 'answered'] }, $or: [{ from: me }, { to: me }] }, { _id: 1, from: 1, status: 1 })
          .lean()
          .then((calls) => calls.forEach((c) => c.status === 'answered' || c.from === me ? finishCall(String(c._id), c.status === 'answered' ? 'ended' : 'missed') : null))
          .catch(() => {});
        broadcastPresence(me, false);
        emitAdmin('presence');
        Profile.updateOne({ email: me }, { lastSeen: new Date() }).catch(() => {});
      }
    });
  });

  return io;
}

/** Force-disconnect a user's sockets (used when admin bans/deletes them). */
export async function kickUser(email, reason) {
  if (!io) return;
  emitTo(email, 'account:blocked', { reason });
  const sockets = await io.in('u:' + email).fetchSockets();
  sockets.forEach((s) => s.disconnect(true));
}
