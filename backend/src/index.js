import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import userRoutes from './routes/user.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import { initRealtime } from './realtime.js';
import { takeOutboxMail } from './auth.js';
import { UPLOAD_DIR } from './upload.js';
import { migrateLegacyRequests } from './migrate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 4000;

const app = express();
app.disable('x-powered-by');
// Behind Render's / Vercel's proxy: use the real client IP (rate limits, logs)
app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com', 'https://images.unsplash.com'],
        mediaSrc: ["'self'", 'blob:', 'https://res.cloudinary.com'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // app may show /uploads images
  })
);

// Request log: method, path, status, user, time — so failed uploads/saves are visible
app.use((req, res, next) => {
  const t = Date.now();
  const url = req.originalUrl.split('?')[0].replace(/(mail-outbox\/).+/, '$1…'); // req.path gets rewritten by mounted routers
  res.on('finish', () => {
    if (!url.startsWith('/api')) return;
    const who = req.me || (url.startsWith('/api/admin') ? 'admin' : url.startsWith('/api/auth') ? (typeof req.body?.email === 'string' ? req.body.email.slice(0, 60) : 'auth') : '-');
    const mark = res.statusCode >= 400 ? 'FAIL' : 'ok  ';
    console.log(`[req] ${mark} ${req.method} ${url} ${res.statusCode} ${who} ${Date.now() - t}ms ${res.locals.errMsg || ''}`);
  });
  next();
});
// Keep the error text for the log line above
app.use((_req, res, next) => {
  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 400 && body?.error) res.locals.errMsg = `"${body.error}"`;
    return json(body);
  };
  next();
});

app.use(express.json({ limit: '200kb' }));
app.get('/api/health', (_req, res) => res.json({ ok: true }));
// The mail relay (mail-script.gs) collects a pending OTP mail here: random id, readable once
app.get('/api/mail-outbox/:id', (req, res) => {
  const mail = takeOutboxMail(req.params.id);
  if (!mail) return res.status(404).json({ error: 'Not found' });
  res.set('cache-control', 'no-store').json(mail);
});

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
app.use('/api/admin', adminRoutes);
app.use('/api/auth', authRoutes);
app.use('/api', userRoutes);

// Production: serve the built React app from the same server
const clientDist = path.join(__dirname, '..', '..', 'web', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api|socket\.io|uploads).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.expose) return res.status(err.status).json({ error: err.message });
  res.status(500).json({ error: 'Server error' });
});

const server = http.createServer(app);
initRealtime(server);

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI missing in server/.env');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
console.log('MongoDB connected');
await migrateLegacyRequests().catch((err) => console.error('[migrate] failed:', err.message));
if (!process.env.ADMIN_PASSWORD) console.warn('ADMIN_PASSWORD not set: admin panel login disabled');
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${PORT} is already in use: the backend is probably running in another terminal.`);
    console.error(`Use that one, or stop it and start again.\n`);
    process.exit(1);
  }
  throw err;
});
server.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
