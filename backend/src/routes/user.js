import { Router } from 'express';
import { Profile } from '../models.js';
import { requireUser } from '../auth.js';
import { wrap } from './common.js';
import profileRoutes from './profile.js';
import discoverRoutes from './discover.js';
import swipeRoutes from './swipe.js';
import chatRoutes from './chat.js';
import socialRoutes from './social.js';
import safetyRoutes from './safety.js';
import boostRoutes from './boost.js';
import insightRoutes from './insights.js';
import supportRoutes from './support.js';

const router = Router();

// Every user route: verified account + valid session token (Authorization: Bearer ...)
router.use(requireUser);
router.use(
  wrap(async (req, res, next) => {
    req.profile = await Profile.findOne({ email: req.me });
    if (req.profile?.banned) return res.status(403).json({ error: 'Your account is suspended', code: 'BANNED' });
    next();
  })
);

router.use(profileRoutes);
router.use(discoverRoutes);
router.use(swipeRoutes);
router.use(chatRoutes);
router.use(socialRoutes);
router.use(safetyRoutes);
router.use(boostRoutes);
router.use(insightRoutes);
router.use(supportRoutes);

export default router;
