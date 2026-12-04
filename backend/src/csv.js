import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { v2 as cloudinary } from 'cloudinary';
import { Account, Profile, Match, Message, isEmail, normEmail } from './models.js';

export const MAX_IMPORT_ROWS = 1000;
export const COLUMNS = ['email', 'name', 'age', 'gender', 'interestedIn', 'city', 'bio', 'interests', 'photos'];
const EXPORT_COLUMNS = [...COLUMNS, 'banned', 'emailVerified', 'matches', 'messagesSent', 'createdAt'];

export const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    /\.csv$/i.test(file.originalname) || /csv|excel|text\/plain/.test(file.mimetype)
      ? cb(null, true)
      : cb(new Error('Only .csv files are allowed (in Excel use "Save As → CSV")')),
}).single('file');

/** Stop Excel/Sheets from executing cell content as a formula (CSV injection). */
const safeCell = (v) => {
  const s = v == null ? '' : String(v);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

const toCsv = (rows, columns) =>
  '﻿' + // BOM so Excel opens UTF-8 (Hindi names, emoji) correctly
  stringify(
    rows.map((r) => columns.map((c) => safeCell(r[c]))),
    { header: true, columns, record_delimiter: '\r\n' }
  );

export function sampleCsv() {
  return toCsv(
    [
      {
        email: 'riya.sharma@example.com',
        name: 'Riya Sharma',
        age: 24,
        gender: 'female',
        interestedIn: 'male',
        city: 'Delhi',
        bio: 'Coffee, books and long drives 🚗',
        interests: 'Reading;Coffee;Travel',
        photos: 'https://res.cloudinary.com/demo/image/upload/woman.jpg;https://res.cloudinary.com/demo/image/upload/lady.jpg',
      },
      {
        email: 'arjun.mehta@example.com',
        name: 'Arjun Mehta',
        age: 27,
        gender: 'male',
        interestedIn: 'female',
        city: 'Mumbai',
        bio: 'Cricket fan. Trekking on weekends.',
        interests: 'Cricket;Fitness;Music',
        photos: 'https://res.cloudinary.com/demo/image/upload/face_top.jpg;https://res.cloudinary.com/demo/image/upload/bike.jpg',
      },
    ],
    COLUMNS
  );
}

export async function exportCsv() {
  const users = await Profile.find().sort({ createdAt: -1 }).lean();
  const emails = users.map((u) => u.email);
  const [accounts, matchAgg, msgAgg] = await Promise.all([
    Account.find({ email: { $in: emails } }, { email: 1, emailVerified: 1 }).lean(),
    Match.aggregate([
      { $project: { people: ['$a', '$b'] } },
      { $unwind: '$people' },
      { $group: { _id: '$people', n: { $sum: 1 } } },
    ]),
    Message.aggregate([{ $group: { _id: '$from', n: { $sum: 1 } } }]),
  ]);
  const verified = new Map(accounts.map((a) => [a.email, a.emailVerified]));
  const matches = new Map(matchAgg.map((x) => [x._id, x.n]));
  const msgs = new Map(msgAgg.map((x) => [x._id, x.n]));
  return toCsv(
    users.map((u) => ({
      ...u,
      interests: u.interests.join(';'),
      photos: u.photos.map((p) => p.url).join(';'),
      banned: u.banned ? 'yes' : 'no',
      emailVerified: verified.get(u.email) ? 'yes' : 'no',
      matches: matches.get(u.email) || 0,
      messagesSent: msgs.get(u.email) || 0,
      createdAt: new Date(u.createdAt).toISOString(),
    })),
    EXPORT_COLUMNS
  );
}

// ---------- Import ----------
const OUR_CLOUD = () => `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/`;
const split = (s) =>
  String(s || '')
    .split(/[;|\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

function validateRow(raw) {
  const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.trim(), typeof v === 'string' ? v.trim() : v]));
  const errors = [];
  const email = normEmail(r.email);
  if (!isEmail(email)) errors.push('invalid email');
  const name = String(r.name || '').slice(0, 60);
  if (!name) errors.push('name is empty');
  const age = Number(r.age);
  if (!Number.isInteger(age) || age < 18 || age > 100) errors.push('age must be 18-100');
  const gender = String(r.gender || '').toLowerCase();
  if (!['male', 'female', 'other'].includes(gender)) errors.push('gender: male/female/other');
  const interestedIn = String(r.interestedIn || 'everyone').toLowerCase();
  if (!['male', 'female', 'everyone'].includes(interestedIn)) errors.push('interestedIn: male/female/everyone');
  const photos = split(r.photos).slice(0, 6);
  if (!photos.length) errors.push('at least 1 photo URL is required');
  const badUrl = photos.find((u) => !/^https:\/\/[^\s]+$/i.test(u));
  if (badUrl) errors.push(`photo URL must start with https://: ${badUrl.slice(0, 40)}`);
  return {
    errors,
    data: {
      email,
      name,
      age,
      gender,
      interestedIn,
      city: String(r.city || '').slice(0, 60),
      bio: String(r.bio || '').slice(0, 500),
      interests: split(r.interests).slice(0, 10).map((s) => s.slice(0, 30)),
      photos,
    },
  };
}

/** Copy an external image into our Cloudinary (validates it really is an image; no hot-linking). */
async function rehost(url, email) {
  if (url.startsWith(OUR_CLOUD())) {
    const m = url.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-z0-9]+$/i);
    return { url, publicId: m ? m[1] : '' };
  }
  const res = await cloudinary.uploader.upload(url, {
    folder: 'kindred-dating',
    tags: [email.replace(/[^a-z0-9]/gi, '_'), 'csv_import'],
    format: 'jpg',
    transformation: [{ width: 1080, height: 1350, crop: 'limit', quality: 'auto' }],
    timeout: 20000,
  });
  return { url: res.secure_url, publicId: res.public_id };
}

/**
 * Imports profiles from CSV text. mode: "create" (skip existing) | "upsert" (update existing).
 * Imported users have no password: they sign in via "Forgot password" (OTP proves the email).
 */
export async function importCsv(text, { mode = 'create', dryRun = false } = {}) {
  let rows;
  try {
    rows = parse(text.replace(/^﻿/, ''), { columns: true, skip_empty_lines: true, trim: true, relax_column_count: true, bom: true });
  } catch (err) {
    return { error: 'Could not read the CSV: ' + err.message };
  }
  if (!rows.length) return { error: 'The CSV has no rows' };
  if (rows.length > MAX_IMPORT_ROWS) return { error: `You can import at most ${MAX_IMPORT_ROWS} rows at a time` };
  const missing = ['email', 'name', 'age', 'gender', 'photos'].filter((c) => !(c in rows[0]));
  if (missing.length) return { error: `Missing columns: ${missing.join(', ')}. See the sample CSV.` };

  const results = [];
  const seen = new Set();
  let created = 0, updated = 0, skipped = 0, failed = 0;

  for (let i = 0; i < rows.length; i++) {
    const rowNo = i + 2; // +1 header, +1 human counting
    const { errors, data } = validateRow(rows[i]);
    if (!errors.length && seen.has(data.email)) errors.push('this email appears twice in the CSV');
    if (errors.length) {
      failed++;
      results.push({ row: rowNo, email: data.email || rows[i].email || '', status: 'error', message: errors.join(', ') });
      continue;
    }
    seen.add(data.email);

    const exists = await Profile.exists({ email: data.email });
    if (exists && mode !== 'upsert') {
      skipped++;
      results.push({ row: rowNo, email: data.email, status: 'skipped', message: 'already exists (choose "Update existing" to overwrite)' });
      continue;
    }
    if (dryRun) {
      exists ? updated++ : created++;
      results.push({ row: rowNo, email: data.email, status: exists ? 'will-update' : 'will-create', message: 'valid' });
      continue;
    }
    try {
      const photos = [];
      for (const u of data.photos) photos.push(await rehost(u, data.email));
      await Profile.findOneAndUpdate(
        { email: data.email },
        { $set: { ...data, photos } }, // data already holds the (normalised) email
        { upsert: true, runValidators: true }
      );
      exists ? updated++ : created++;
      results.push({ row: rowNo, email: data.email, status: exists ? 'updated' : 'created', message: `${photos.length} photo(s)` });
    } catch (err) {
      failed++;
      results.push({ row: rowNo, email: data.email, status: 'error', message: 'photo/save failed: ' + (err.message || err.error?.message || 'unknown') });
    }
  }
  return { total: rows.length, created, updated, skipped, failed, dryRun, results };
}
