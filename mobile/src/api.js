import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { keepOffline, readOffline, saveOffline, setOffline } from './offline';

/**
 * Backend address, worked out automatically:
 *  1. EXPO_PUBLIC_API_URL if set (production / hosted backend) → used directly.
 *  2. Development: go THROUGH the Expo dev server, which proxies "/_backend/*"
 *     to the backend on the laptop (see metro.config.js). Whatever address the
 *     phone used to load the app (LAN IP, hotspot, or --tunnel) also reaches the backend.
 */
const PROXY_PATH = '/_backend';

// Hosted backend (Render). Used by the installed app (APK) and by over-the-air updates.
const PROD_API = 'https://kindred-backend-dpci.onrender.com';

function resolve() {
  const hosted = process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? '' : PROD_API);
  if (hosted) {
    return { base: hosted.replace(/\/$/, ''), socketPath: '/socket.io' };
  }
  const hostUri = Constants.expoConfig?.hostUri; // "192.168.1.8:8081" or "abc-8081.exp.direct"
  let origin;
  if (hostUri) origin = (/\.exp\.direct/.test(hostUri) ? 'https://' : 'http://') + hostUri;
  else if (Platform.OS === 'web' && typeof location !== 'undefined') origin = location.origin;
  else origin = 'http://localhost:8081';
  return { base: origin + PROXY_PATH, socketPath: PROXY_PATH + '/socket.io' };
}

const resolved = resolve();
/** Base for /api and /uploads */
export const API_URL = resolved.base;
/** socket.io connects to the origin with this path */
export const SOCKET_ORIGIN = API_URL.replace(/^(https?:\/\/[^/]+).*$/, '$1');
export const SOCKET_PATH = resolved.socketPath;

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normEmail = (e) => String(e || '').trim().toLowerCase();

// ---------- Persistent login: session token + email in secure storage ----------
const TOKEN = 'kindred_token';
const EMAIL = 'kindred_email';
const get = (k) => (Platform.OS === 'web' ? Promise.resolve(localStorage.getItem(k)) : SecureStore.getItemAsync(k));
const put = (k, v) => (Platform.OS === 'web' ? Promise.resolve(localStorage.setItem(k, v)) : SecureStore.setItemAsync(k, v));
const del = (k) => (Platform.OS === 'web' ? Promise.resolve(localStorage.removeItem(k)) : SecureStore.deleteItemAsync(k));
export const storage = {
  get: async () => {
    const [token, email] = await Promise.all([get(TOKEN), get(EMAIL)]);
    return token && email ? { token, email } : null;
  },
  set: (token, email) => Promise.all([put(TOKEN, token), put(EMAIL, email)]),
  clear: () => Promise.all([del(TOKEN), del(EMAIL)]),
};

let currentToken = null;
export const setApiToken = (t) => {
  currentToken = t;
};
export const getApiToken = () => currentToken;

// Session revoked / expired → the session provider logs out
let onAuthLost = () => {};
export const setOnAuthLost = (fn) => {
  onAuthLost = fn;
};

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, { method = 'GET', body, auth = true, timeout } = {}) {
  const isForm = body instanceof FormData;
  const cacheable = method === 'GET' && auth && keepOffline(path);
  let res;
  // Weak or no signal: don't wait forever for screens we have a saved copy of
  const limit = cacheable && (await readOffline(path)) ? 8000 : timeout;
  const ctrl = limit ? new AbortController() : null;
  const timer = ctrl && setTimeout(() => ctrl.abort(), limit);
  try {
    res = await fetch(API_URL + '/api' + path, {
      signal: ctrl?.signal,
      method,
      headers: {
        ...(auth && currentToken ? { Authorization: 'Bearer ' + currentToken } : {}),
        // Never set Content-Type for FormData: the runtime adds the multipart boundary
        ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
  } catch (err) {
    clearTimeout(timer);
    const msg = String(err?.message || err);
    console.warn('[api]', method, path, msg);
    setOffline(true);
    // No internet: show what we saved last time instead of an error
    if (cacheable) {
      const saved = await readOffline(path);
      if (saved) return { ...saved, _offline: true };
    }
    if (/network|connect|timed? ?out|unreachable|refused|abort/i.test(msg)) {
      throw new ApiError(__DEV__ ? `Can't reach the server (${API_URL}). Is your phone on the same Wi-Fi?` : "Can't reach the server. Check your internet and try again.", 0);
    }
    throw new ApiError(`Request failed: ${msg}`, -1);
  }
  clearTimeout(timer);
  setOffline(false);
  const data = await res.json().catch(() => ({}));
  if (res.ok && cacheable) saveOffline(path, data);
  if (!res.ok) {
    if (res.status === 401 && data.code === 'AUTH' && auth) onAuthLost();
    const e = new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code);
    e.data = data;
    throw e;
  }
  return data;
}

/** Public auth endpoints: signup / verify / login / resend / forgot / reset / logout */
// 75 s leaves room for the free server to wake up (~50 s) without spinning forever
export const authApi = (path, body) => api('/auth' + path, { method: 'POST', body, auth: path === '/logout' || path === '/push-token', timeout: 75000 });

/**
 * Upload one picked asset (ImagePicker) to `/upload` (photo) or `/upload/video`.
 *
 * Expo SDK 58 replaces global fetch with expo/fetch, which does NOT accept the old
 * React Native `{ uri, name, type }` FormData object. The supported way is a `File`
 * from expo-file-system (it implements Blob).
 */
async function uploadAsset(asset, field, path) {
  const fd = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(asset.uri)).blob();
    fd.append(field, blob, asset.fileName || (field === 'video' ? 'video.mp4' : 'photo.jpg'));
  } else {
    fd.append(field, new File(asset.uri));
  }
  return api(path, { method: 'POST', body: fd });
}
/** → { url, publicId } */
export const uploadPhoto = (asset) => uploadAsset(asset, 'photo', '/upload');
/** → { url, publicId, thumb } */
export const uploadVideo = (asset) => uploadAsset(asset, 'video', '/upload/video');

/** Locally stored media come back as "/uploads/x.jpg" — make them absolute. */
/**
 * Full URL for an uploaded file. Cloudinary images are resized on the fly to `w` pixels wide
 * (and auto-compressed), so phones download a fraction of the original photo.
 */
export const mediaUrl = (url, w = 1080) => {
  if (!url) return url;
  if (url.startsWith('/')) return API_URL + url;
  const i = url.indexOf('/image/upload/');
  if (w && i > 0 && url.includes('res.cloudinary.com')) {
    const rest = url.slice(i + 14);
    if (!/^[a-z]{1,3}_[^/]*\//.test(rest)) return url.slice(0, i + 14) + `c_limit,w_${w},q_auto/` + rest;
  }
  return url;
};
