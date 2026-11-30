#!/usr/bin/env node
// Production server: serves the built app from dist/, provides /api/refresh for the
// in-app "Check now" button, and runs the automatic 20-minute checks during auction hours.
// No dependencies beyond Node itself.
//
//   npm run build && npm start
//
// Environment:
//   PORT        default 8080
//   HOST        default 127.0.0.1 (put Nginx or a load balancer in front; use 0.0.0.0 to listen on all interfaces)
//   LIVE_FETCH  "off" disables automatic checks (manual "Check now" still works)
//   DATA_DIR    where auction data is read and written (default dist/data)

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRefreshHandler, createRefresher } from './refresh.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? path.join(DIST, 'data'));
const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '127.0.0.1';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
};

/** Resolve a URL path inside dist/, or null if it would escape it. */
function resolveStatic(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const full = path.resolve(DIST, `.${path.posix.normalize(`/${decoded}`)}`);
  return full === DIST || full.startsWith(DIST + path.sep) ? full : null;
}

function cacheControl(urlPath) {
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable'; // hashed file names
  return 'no-cache'; // index.html and /data/*.json must always be revalidated
}

async function serveFile(res, file, urlPath, method) {
  const info = await stat(file);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': cacheControl(urlPath),
    'Last-Modified': info.mtime.toUTCString(),
  });
  if (method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

async function isFile(file) {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

const refresher = createRefresher({ dataDir: DATA_DIR, auto: process.env.LIVE_FETCH !== 'off' });
const handleRefresh = createRefreshHandler(refresher);

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/api/refresh') return await handleRefresh(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...SECURITY_HEADERS, Allow: 'GET, HEAD' });
      return res.end();
    }

    const file = resolveStatic(url.pathname);
    if (!file) {
      res.writeHead(400, SECURITY_HEADERS);
      return res.end();
    }
    if (await isFile(file)) return await serveFile(res, file, url.pathname, req.method);

    // Unknown data or asset files are real 404s; everything else is a client-side route.
    if (url.pathname.startsWith('/data/') || url.pathname.startsWith('/assets/') || path.extname(url.pathname)) {
      res.writeHead(404, SECURITY_HEADERS);
      return res.end();
    }
    return await serveFile(res, path.join(DIST, 'index.html'), '/index.html', req.method);
  } catch (err) {
    console.error('[server] request failed', err);
    if (!res.headersSent) res.writeHead(500, SECURITY_HEADERS);
    res.end();
  }
});

if (!(await isFile(path.join(DIST, 'index.html')))) {
  console.error('dist/index.html not found. Run "npm run build" first.');
  process.exit(1);
}

server.listen(PORT, HOST, () => {
  refresher.start();
  const auto = process.env.LIVE_FETCH === 'off' ? 'off' : 'every 20 min, Mon–Sat 09:30–20:10 IST, plus nightly full refresh';
  console.log(`Elakka Today on http://${HOST}:${PORT} · data in ${DATA_DIR} · automatic checks ${auto}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    refresher.stop();
    server.close(() => process.exit(0));
  });
}
