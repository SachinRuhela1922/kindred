// Realtime (Socket.io) server. Empty in dev (Vite proxies it); on Vercel it points at the Render backend,
// because Vercel rewrites can't carry WebSockets. REST calls stay relative (/api is rewritten by vercel.json).
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined;

export const TOKEN_KEY = 'dating:token';
export const EMAIL_KEY = 'dating:email';
export const ADMIN_KEY = 'dating:adminToken';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normEmail = (e) => String(e || '').trim().toLowerCase();

export class ApiError extends Error {
  constructor(message, status, code, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    Object.assign(this, extra);
  }
}

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const isForm = body instanceof FormData;
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
  } catch {
    throw new ApiError("Couldn't reach the server. Check your connection.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code, data);
  return data;
}

// Session expired / revoked → let the app log out
export const onAuthLost = new EventTarget();

/** Logged-in user API (Authorization: Bearer <session token>) */
export async function api(path, opts = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  try {
    return await request('/api' + path, { ...opts, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...opts.headers } });
  } catch (err) {
    if (err.status === 401 && err.code === 'AUTH') onAuthLost.dispatchEvent(new Event('lost'));
    throw err;
  }
}

/** Public auth endpoints (signup / verify / login / forgot / reset) */
export const authApi = (path, body) => request('/api/auth' + path, { method: 'POST', body });

export const adminApi = (path, opts = {}) =>
  request('/api/admin' + path, { ...opts, headers: { 'x-admin-token': localStorage.getItem(ADMIN_KEY) || '', ...opts.headers } });

/** Upload an image File → { url, publicId } */
export function uploadImage(file) {
  const fd = new FormData();
  fd.append('photo', file);
  return api('/upload', { method: 'POST', body: fd });
}

/** Upload a video File → { url, publicId, thumb } */
export function uploadVideo(file) {
  const fd = new FormData();
  fd.append('video', file);
  return api('/upload/video', { method: 'POST', body: fd });
}

/** Download a file from an admin endpoint (token goes in a header, never in the URL) */
export async function adminDownload(path, fallbackName) {
  const res = await fetch('/api/admin' + path, { headers: { 'x-admin-token': localStorage.getItem(ADMIN_KEY) || '' } });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error || `Download failed (${res.status})`, res.status);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
