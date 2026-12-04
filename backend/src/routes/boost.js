import { Router } from 'express';
import { BOOST_COOLDOWN_HOURS, BOOST_MINUTES, boostReadyAt, isBoosted, publicProfile } from '../models.js';
import { emitAdmin } from '../presence.js';
import { bad, needProfile, wrap } from './common.js';

const router = Router();

// Free Boost: be shown first in Discover for 30 minutes, then wait a few hours for the next one
router.post(
  '/boost',
  needProfile,
  wrap(async (req, res) => {
    const me = req.profile;
    if (isBoosted(me)) return bad(res, 'You are already boosted', 409);
    const ready = boostReadyAt(me);
    if (ready) return res.status(429).json({ error: `Your next free Boost is ready in ${Math.ceil((ready - Date.now()) / 60_000)} min`, code: 'BOOST_COOLDOWN', readyAt: ready });
    me.boostUntil = new Date(Date.now() + BOOST_MINUTES * 60_000);
    await me.save();
    emitAdmin('boost');
    res.json({ profile: publicProfile(me), boostUntil: me.boostUntil, cooldownHours: BOOST_COOLDOWN_HOURS });
  })
);

export default router;
