import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';

export const UPLOAD_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads');

const cloudReady = !!(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);
if (cloudReady) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

const ALLOWED = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/heic': '.heic', // iPhone photos
  'image/heif': '.heif',
};
const EXT_TYPE = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif' };

export const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    // Some phones send a generic type; fall back to the file extension
    if (!ALLOWED[file.mimetype]) {
      const ext = String(file.originalname || '').split('.').pop().toLowerCase();
      if (EXT_TYPE[ext]) file.mimetype = EXT_TYPE[ext];
    }
    if (ALLOWED[file.mimetype]) return cb(null, true);
    console.warn(`[upload] rejected type "${file.mimetype}" name="${file.originalname}"`);
    cb(new Error('Only JPG, PNG, WEBP, GIF or HEIC images are allowed'));
  },
}).single('photo');

function uploadToCloudinary(buffer, email) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'kindred-dating',
        tags: [email.replace(/[^a-z0-9]/gi, '_')],
        format: 'jpg', // normalise HEIC etc. so every app/browser can show it
        transformation: [{ width: 1080, height: 1350, crop: 'limit', quality: 'auto' }],
      },
      (err, res) => (err ? reject(err) : resolve({ url: res.secure_url, publicId: res.public_id }))
    );
    stream.end(buffer);
  });
}

async function saveLocally(file) {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const name = crypto.randomUUID() + ALLOWED[file.mimetype];
  await fs.writeFile(path.join(UPLOAD_DIR, name), file.buffer);
  return { url: '/uploads/' + name, publicId: 'local:' + name };
}

/** Upload to Cloudinary; if it is not configured or fails, keep the file on local disk. */
export async function storePhoto(file, email) {
  if (cloudReady) {
    try {
      return await uploadToCloudinary(file.buffer, email);
    } catch (err) {
      console.warn('Cloudinary upload failed, saving locally:', err.message);
    }
  }
  return saveLocally(file);
}

export async function deletePhoto(publicId, resourceType = 'image') {
  if (!publicId) return;
  try {
    if (publicId.startsWith('local:')) {
      const name = path.basename(publicId.slice(6));
      await fs.unlink(path.join(UPLOAD_DIR, name));
    } else if (cloudReady) {
      await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
    }
  } catch (err) {
    console.warn('Photo delete failed:', publicId, err.message);
  }
}

// ---------- Video (reels, video stories) ----------
const VIDEO_TYPES = { 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'video/3gpp': '.3gp', 'video/x-matroska': '.mkv' };
const VIDEO_EXT = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp', mkv: 'video/x-matroska', m4v: 'video/mp4' };

export const videoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 80 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!VIDEO_TYPES[file.mimetype]) {
      const ext = String(file.originalname || '').split('.').pop().toLowerCase();
      if (VIDEO_EXT[ext]) file.mimetype = VIDEO_EXT[ext];
    }
    if (VIDEO_TYPES[file.mimetype]) return cb(null, true);
    cb(new Error('Only MP4, MOV or WEBM videos are allowed'));
  },
}).single('video');

/** Upload a video → { url, publicId, thumb }. Cloudinary converts to MP4 and gives us a poster frame. */
export async function storeVideo(file, email) {
  if (cloudReady) {
    try {
      const res = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            resource_type: 'video',
            folder: 'kindred-dating/video',
            tags: [email.replace(/[^a-z0-9]/gi, '_')],
            format: 'mp4',
            transformation: [{ width: 1080, height: 1920, crop: 'limit', quality: 'auto' }],
          },
          (err, r) => (err ? reject(err) : resolve(r))
        );
        stream.end(file.buffer);
      });
      const thumb = res.secure_url.replace('/upload/', '/upload/so_0,w_540/').replace(/\.\w+$/, '.jpg');
      return { url: res.secure_url, publicId: res.public_id, thumb };
    } catch (err) {
      console.warn('Cloudinary video upload failed, saving locally:', err.message);
    }
  }
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const name = crypto.randomUUID() + VIDEO_TYPES[file.mimetype];
  await fs.writeFile(path.join(UPLOAD_DIR, name), file.buffer);
  return { url: '/uploads/' + name, publicId: 'local:' + name, thumb: '' };
}

/** Media URLs we accept from clients: our Cloudinary account or our own /uploads. */
export const isOurMedia = (url) => typeof url === 'string' && /^(https:\/\/res\.cloudinary\.com\/|\/uploads\/)/.test(url);

const PAGE_HOSTS = /(^|\.)(youtube\.com|youtu\.be|instagram\.com|facebook\.com|fb\.watch|tiktok\.com|vimeo\.com|x\.com|twitter\.com|drive\.google\.com|dailymotion\.com)$/i;

/**
 * Admin pasted a video link → copy it into our Cloudinary account (MP4 + poster frame),
 * so it plays reliably on every phone and isn't lost if the original link dies.
 */
export async function storeVideoFromLink(link) {
  let u;
  try {
    u = new URL(String(link || '').trim());
  } catch {
    throw new Error('That is not a valid link');
  }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Use an http(s) link');
  if (PAGE_HOSTS.test(u.hostname))
    throw new Error(`${u.hostname} links are web pages, not video files. Paste a direct video link (ending in .mp4) or upload the file instead.`);

  if (cloudReady) {
    const base = { resource_type: 'video', folder: 'kindred-dating/video', tags: ['official'] };
    let res;
    try {
      res = await cloudinary.uploader.upload(u.href, { ...base, format: 'mp4', transformation: [{ width: 1080, height: 1920, crop: 'limit', quality: 'auto' }] });
    } catch (err) {
      const msg = err?.message || err?.error?.message || String(err);
      // Big videos can't be converted on the fly: store as-is instead
      if (/too large|synchronous/i.test(msg)) res = await cloudinary.uploader.upload(u.href, base).catch((e) => Promise.reject(new Error(e?.message || e?.error?.message || 'Upload failed')));
      else throw new Error(/resource not found|404|invalid|unsupported|not a video/i.test(msg) ? 'Could not read a video from that link. Make sure it opens the video file itself (e.g. ends in .mp4).' : 'Could not copy that video: ' + msg);
    }
    const thumb = res.secure_url.replace('/upload/', '/upload/so_0,w_540/').replace(/\.\w+$/, '.jpg');
    return { url: res.secure_url, publicId: res.public_id, thumb };
  }

  // No Cloudinary: check it really is a video and use the link directly
  const head = await fetch(u.href, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const type = head?.headers.get('content-type') || '';
  if (!head?.ok || !type.startsWith('video/')) throw new Error('That link does not point to a video file (e.g. ending in .mp4)');
  return { url: u.href, publicId: '', thumb: '' };
}
