// Learn more: https://docs.expo.dev/guides/customizing-metro/
const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * Dev proxy: the phone reaches the backend THROUGH the Expo dev server.
 *   <expo-host>/_backend/api/...       → http://localhost:4000/api/...
 *   <expo-host>/_backend/uploads/...   → http://localhost:4000/uploads/...
 *   <expo-host>/_backend/socket.io/... → http://localhost:4000/socket.io/... (long-polling)
 * So if the phone can load the app, it can reach the backend too — no IP setup,
 * works on any Wi-Fi/hotspot and with `expo start --tunnel`.
 */
const PREFIX = '/_backend';
const BACKEND_PORT = Number(process.env.BACKEND_PORT || 4000);

function backendProxy(req, res) {
  const headers = { ...req.headers, host: `localhost:${BACKEND_PORT}` };
  delete headers.origin; // backend CORS is for the web app; phone requests need none
  const upstream = http.request(
    { host: '127.0.0.1', port: BACKEND_PORT, method: req.method, path: req.url.slice(PREFIX.length) || '/', headers },
    (up) => {
      res.writeHead(up.statusCode || 502, up.headers);
      up.pipe(res);
    }
  );
  upstream.on('error', (err) => {
    if (res.headersSent) return res.end();
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: `Backend (port ${BACKEND_PORT}) is not reachable: ${err.code || err.message}` }));
  });
  req.pipe(upstream);
}

config.server = config.server || {};
const previous = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (metroMiddleware, server) => {
  const next = previous ? previous(metroMiddleware, server) : metroMiddleware;
  return (req, res, nextFn) => {
    if (req.url === PREFIX || req.url.startsWith(PREFIX + '/')) return backendProxy(req, res);
    return next(req, res, nextFn);
  };
};

module.exports = config;
