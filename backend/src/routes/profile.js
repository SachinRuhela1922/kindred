import { Router } from 'express';
import { LOOKING_FOR, Profile, publicProfile } from '../models.js';
import { deletePhoto, isOurMedia, photoUpload, storePhoto, storeVideo, videoUpload } from '../upload.js';
import { emitAdmin } from '../presence.js';
import { kickUser } from '../realtime.js';
import { bad, deleteUserEverywhere, needProfile, wrap } from './common.js';

const router = Router();
const MAX_PHOTOS = 6;
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const bool = (v) => v === true || v === 'true';

router.get('/me', (req, res) => res.json({ email: req.me, profile: publicProfile(req.profile) }));

function cleanProfileInput(body) {
  const errors = [];
  const name = str(body.name, 60);
  const age = Number(body.age);
  const gender = body.gender;
  const interestedIn = body.interestedIn || 'everyone';
  if (!name) errors.push('Name is required');
  if (!Number.isInteger(age) || age < 18 || age > 100) errors.push('Age must be between 18 and 100');
  if (!['male', 'female', 'other'].includes(gender)) errors.push('Choose your gender');
  if (!['male', 'female', 'everyone'].includes(interestedIn)) errors.push('Choose who you want to meet');

  const photos = Array.isArray(body.photos) ? body.photos : [];
  if (photos.length < 1) errors.push('Add at least 1 photo');
  if (photos.length > MAX_PHOTOS) errors.push(`You can add up to ${MAX_PHOTOS} photos`);
  const cleanPhotos = photos.filter((p) => p && isOurMedia(p.url)).map((p) => ({ url: p.url, publicId: String(p.publicId || '') }));
  if (cleanPhotos.length !== photos.length) errors.push('A photo is invalid, please upload it again');

  const interests = (Array.isArray(body.interests) ? body.interests : String(body.interests || '').split(','))
    .map((s) => str(s, 30))
    .filter(Boolean)
    .slice(0, 12);

  const height = body.height ? Number(body.height) : null;
  if (height != null && (!Number.isFinite(height) || height < 120 || height > 230)) errors.push('Height must be between 120 and 230 cm');
  const lookingFor = LOOKING_FOR.includes(body.lookingFor) ? body.lookingFor : '';
  const prompts = (Array.isArray(body.prompts) ? body.prompts : [])
    .map((p) => ({ q: str(p?.q, 80), a: str(p?.a, 200) }))
    .filter((p) => p.q && p.a)
    .slice(0, 3);

  return {
    errors,
    data: {
      name,
      age,
      gender,
      interestedIn,
      city: str(body.city, 60),
      bio: str(body.bio, 500),
      interests,
      photos: cleanPhotos,
      jobTitle: str(body.jobTitle, 60),
      company: str(body.company, 60),
      school: str(body.school, 80),
      height,
      lookingFor,
      prompts,
    },
  };
}

router.put(
  '/me',
  wrap(async (req, res) => {
    const { errors, data } = cleanProfileInput(req.body || {});
    if (errors.length) return bad(res, errors.join('. '));

    const isNew = !req.profile;
    const oldIds = req.profile?.photos.map((p) => p.publicId) || [];
    const profile = await Profile.findOneAndUpdate(
      { email: req.me },
      { $set: data, $setOnInsert: { email: req.me } },
      { new: true, upsert: true, runValidators: true }
    );
    const keep = new Set(data.photos.map((p) => p.publicId));
    oldIds.filter((id) => id && !keep.has(id)).forEach((id) => deletePhoto(id));

    emitAdmin(isNew ? 'user:new' : 'user:update', { email: req.me });
    res.json({ profile: publicProfile(profile) });
  })
);

// Discovery preferences, privacy and notification switches
router.patch(
  '/me/settings',
  needProfile,
  wrap(async (req, res) => {
    const b = req.body || {};
    const set = {};
    if (b.interestedIn && ['male', 'female', 'everyone'].includes(b.interestedIn)) set.interestedIn = b.interestedIn;
    if (b.prefs) {
      const min = Math.max(18, Math.min(100, Number(b.prefs.ageMin) || 18));
      const max = Math.max(min, Math.min(100, Number(b.prefs.ageMax) || 60));
      set['prefs.ageMin'] = min;
      set['prefs.ageMax'] = max;
      if (b.prefs.maxDistanceKm != null) set['prefs.maxDistanceKm'] = Math.max(1, Math.min(500, Number(b.prefs.maxDistanceKm) || 100));
      if (b.prefs.verifiedOnly != null) set['prefs.verifiedOnly'] = bool(b.prefs.verifiedOnly);
    }
    for (const k of ['hideAge', 'hideDistance', 'showOnline', 'readReceipts', 'incognito', 'paused']) {
      if (b.privacy?.[k] != null) set['privacy.' + k] = bool(b.privacy[k]);
    }
    for (const k of ['messages', 'matches', 'likes', 'calls']) {
      if (b.notifPrefs?.[k] != null) set['notifPrefs.' + k] = bool(b.notifPrefs[k]);
    }
    // Incognito is a premium feature
    const p = await Profile.findOneAndUpdate({ email: req.me }, { $set: set }, { new: true });
    res.json({ profile: publicProfile(p) });
  })
);

router.post(
  '/me/location',
  needProfile,
  wrap(async (req, res) => {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return bad(res, 'Invalid location');
    const set = { location: { type: 'Point', coordinates: [lng, lat] }, locationUpdatedAt: new Date() };
    const city = str(req.body?.city, 60);
    if (city) set.city = city;
    const p = await Profile.findOneAndUpdate({ email: req.me }, { $set: set }, { new: true });
    res.json({ profile: publicProfile(p) });
  })
);

router.post('/upload', (req, res, next) =>
  photoUpload(req, res, async (err) => {
    try {
      if (err) return bad(res, err.message);
      if (!req.file) return bad(res, 'No photo received');
      res.json(await storePhoto(req.file, req.me));
    } catch (e) {
      next(e);
    }
  })
);

router.post('/upload/video', (req, res, next) =>
  videoUpload(req, res, async (err) => {
    try {
      if (err) return bad(res, err.code === 'LIMIT_FILE_SIZE' ? 'Video is too large (max 80 MB)' : err.message);
      if (!req.file) return bad(res, 'No video received');
      res.json(await storeVideo(req.file, req.me));
    } catch (e) {
      next(e);
    }
  })
);

// Delete an uploaded file that was never saved (user removed it before saving)
router.delete(
  '/upload',
  wrap(async (req, res) => {
    const publicId = String(req.body?.publicId || '');
    const inProfile = req.profile?.photos.some((p) => p.publicId === publicId);
    const tagged = publicId.startsWith('local:') || publicId.startsWith('kindred-dating/');
    if (publicId && !inProfile && tagged) await deletePhoto(publicId, publicId.includes('/video/') ? 'video' : 'image');
    res.json({ ok: true });
  })
);

// Photo verification: user uploads a selfie, a moderator compares it with their photos
router.post(
  '/me/verification',
  needProfile,
  wrap(async (req, res) => {
    const selfie = req.body?.selfie;
    if (!selfie || !isOurMedia(selfie.url)) return bad(res, 'Upload a selfie first');
    if (req.profile.verification?.status === 'approved') return bad(res, 'You are already verified');
    const old = req.profile.verification?.selfie?.publicId;
    req.profile.verification = { status: 'pending', selfie: { url: selfie.url, publicId: String(selfie.publicId || '') }, note: '', at: new Date() };
    await req.profile.save();
    if (old && old !== selfie.publicId) deletePhoto(old);
    emitAdmin('verification', { email: req.me });
    res.json({ profile: publicProfile(req.profile) });
  })
);

// Permanently delete my account and all my data
router.delete(
  '/me',
  wrap(async (req, res) => {
    await deleteUserEverywhere(req.me);
    await kickUser(req.me, 'deleted');
    emitAdmin('user:delete', { email: req.me });
    res.json({ ok: true });
  })
);

export default router;
