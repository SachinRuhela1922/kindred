import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';

/**
 * Offline copy of server data, kept in the app's own storage on the phone.
 *
 * Every successful GET of a screen's data (profile, chats, messages, likes, matches,
 * notifications…) is saved here. When the phone has no internet, `api()` answers
 * from this copy instead, so the app still opens and shows chats and messages.
 * Each account has its own copy; logging out deletes it.
 */

// Which GET requests are worth keeping (first page only for messages)
const KEEP = [
  /^\/me$/,
  /^\/matches$/,
  /^\/calls$/,
  /^\/likes$/,
  /^\/likes\/sent$/,
  /^\/notifications$/,
  /^\/favorites$/,
  /^\/stories$/,
  /^\/quota$/,
  /^\/blocks$/,
  /^\/discover(\?.*)?$/,
  /^\/profiles\/[^/?]+$/,
  /^\/messages\?with=[^&]+$/,
];
export const keepOffline = (path) => KEEP.some((re) => re.test(path));

const web = Platform.OS === 'web';
let user = null; // whose data we're caching
const mem = new Map(); // key → data, so repeated reads don't touch the disk

let dir = null;
function folder() {
  if (web) return null;
  if (!dir) {
    dir = new Directory(Paths.document, 'kindred-offline');
    if (!dir.exists) dir.create({ intermediates: true });
  }
  return dir;
}

// Short, file-name-safe name for a key
function fileName(key) {
  let h1 = 5381,
    h2 = 52711;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    h1 = (h1 * 33) ^ c;
    h2 = (h2 * 33) ^ c;
  }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)) + '.json';
}
const fullKey = (path) => `${user}|${path}`;

export function setOfflineUser(email) {
  if (email !== user) mem.clear();
  user = email || null;
}

/** Save the latest data for a request path (fire and forget). */
export function saveOffline(path, data) {
  if (!user) return;
  const key = fullKey(path);
  mem.set(key, data);
  const text = JSON.stringify({ key, at: Date.now(), data });
  try {
    if (web) localStorage.setItem('kindred-offline:' + key, text);
    else new File(folder(), fileName(key)).write(text).catch(() => {});
  } catch {}
}

/** Same as readOffline but immediate, so a screen can draw saved data on its very first frame. */
export function peekOffline(path) {
  if (!user) return null;
  const key = fullKey(path);
  if (mem.has(key)) return mem.get(key);
  try {
    let text = null;
    if (web) text = localStorage.getItem('kindred-offline:' + key);
    else {
      const f = new File(folder(), fileName(key));
      if (f.exists) text = f.textSync();
    }
    const saved = text && JSON.parse(text);
    if (!saved || saved.key !== key) return null;
    mem.set(key, saved.data);
    return saved.data;
  } catch {
    return null;
  }
}

/** The saved data for a path, or null. */
export async function readOffline(path) {
  if (!user) return null;
  const key = fullKey(path);
  if (mem.has(key)) return mem.get(key);
  try {
    let text = null;
    if (web) text = localStorage.getItem('kindred-offline:' + key);
    else {
      const f = new File(folder(), fileName(key));
      if (f.exists) text = await f.text();
    }
    if (!text) return null;
    const saved = JSON.parse(text);
    if (saved.key !== key) return null; // hash collision guard
    mem.set(key, saved.data);
    return saved.data;
  } catch {
    return null;
  }
}

/** Delete everything saved (on logout). */
export function clearOffline() {
  mem.clear();
  try {
    if (web) Object.keys(localStorage).filter((k) => k.startsWith('kindred-offline:')).forEach((k) => localStorage.removeItem(k));
    else {
      const d = folder();
      if (d.exists) d.delete();
      dir = null;
    }
  } catch {}
}

// ---------- Online / offline status, for the "You're offline" strip ----------
let offline = false;
const watchers = new Set();
export function setOffline(v) {
  if (v === offline) return;
  offline = v;
  watchers.forEach((fn) => fn(v));
}
export const isOffline = () => offline;
export function onOfflineChange(fn) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}
