import { Account, Notification, Profile } from './models.js';
import { emitTo, isActive } from './presence.js';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/**
 * Remote push via Expo's push service. Only reaches devices running a development /
 * production build that registered a token (Expo Go cannot receive remote push since SDK 53;
 * there the app shows local notifications from socket events instead).
 * Fire-and-forget: never throws.
 */
export async function sendPush(email, { title, body, data = {} }) {
  try {
    const acc = await Account.findOne({ email }, { pushTokens: 1 }).lean();
    const tokens = acc?.pushTokens || [];
    if (!tokens.length) return;

    const messages = tokens.slice(0, 100).map((to) => ({
      to,
      title,
      body: String(body).slice(0, 180),
      data,
      sound: 'default',
      channelId: data.type === 'call' ? 'calls' : 'default',
      priority: 'high',
    }));
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { accept: 'application/json', 'accept-encoding': 'gzip, deflate', 'content-type': 'application/json' },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(8000),
    });
    const json = await res.json().catch(() => ({}));
    // Drop tokens Expo says are dead
    const dead = (json.data || [])
      .map((ticket, i) => (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? messages[i].to : null))
      .filter(Boolean);
    if (dead.length) await Account.updateOne({ email }, { $pull: { pushTokens: { $in: dead } } });
  } catch (err) {
    console.warn('[push] failed for', email, err.message);
  }
}

const PREF_FOR = { message: 'messages', match: 'matches', like: 'likes', superlike: 'likes', call: 'calls' };

/**
 * One place for every user-facing notification:
 *  - saved to the in-app notification centre (except chat messages, which have their own unread counts)
 *  - pushed live over the socket ("notify" event) so the app shows a banner / system notification
 *  - sent as a remote push when the user doesn't have the app open in the foreground
 * Respects the user's notification preferences. Never throws.
 */
export async function notifyUser(email, { type, title, body = '', data = {}, store = type !== 'message' }) {
  try {
    const p = await Profile.findOne({ email }, { notifPrefs: 1 }).lean();
    const pref = PREF_FOR[type];
    const allowed = !pref || p?.notifPrefs?.[pref] !== false;

    let id = null;
    if (store) {
      const n = await Notification.create({ email, type, title, body, data });
      id = String(n._id);
    }
    if (!allowed) return;
    emitTo(email, 'notify', { id, type, title, body, data, at: new Date() });
    if (!isActive(email)) sendPush(email, { title, body, data: { ...data, type } });
  } catch (err) {
    console.warn('[notify] failed for', email, err.message);
  }
}
