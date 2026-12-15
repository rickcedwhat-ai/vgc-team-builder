import http from 'node:http';
import { readFile, writeFile, stat, mkdir, readdir, unlink, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { createCapture } from './capture.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 5188;
const dataFile = process.env.ROSTER_FILE ? path.resolve(process.env.ROSTER_FILE) : path.join(root, 'data', 'roster.json');
const historyDir = path.join(path.dirname(dataFile), 'history');
const publicDir = path.join(root, 'public');
const MAX_HISTORY = 100;
const SNAPSHOT_INTERVAL_MS = 60_000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

let lastSnapshotAt = 0;

async function mtimeOf(file) {
  return String((await stat(file)).mtimeMs);
}

// Newest change to the app's own files, so open tabs can reload instead of running old code.
async function appVersion() {
  const files = (await readdir(publicDir)).filter((f) => /\.(js|css|html)$/.test(f));
  const times = await Promise.all(files.map(async (f) => (await stat(path.join(publicDir, f))).mtimeMs));
  return String(Math.max(0, ...times));
}

async function snapshot(raw) {
  const now = Date.now();
  if (now - lastSnapshotAt < SNAPSHOT_INTERVAL_MS) return;
  lastSnapshotAt = now;
  await mkdir(historyDir, { recursive: true });
  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
  await writeFile(path.join(historyDir, `roster-${stamp}.json`), raw);
  const files = (await readdir(historyDir)).filter((f) => f.endsWith('.json')).sort();
  const stale = files.slice(0, Math.max(0, files.length - MAX_HISTORY));
  await Promise.all(stale.map((f) => unlink(path.join(historyDir, f))));
}

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const readBody = async (req) => (await readRaw(req)).toString('utf8');

const demo = dataFile === path.join(root, 'data', 'demo', 'roster.json');
const capture = createCapture({ root, dataFile });

async function handleCapture(req, res, pathname) {
  if (pathname === '/api/capture/demo-frame' && req.method === 'POST') {
    if (!demo) return sendJson(res, 403, { error: 'Recording playback requires the demo server.' });
    return sendJson(res, 200, await capture.frame(await readRaw(req)));
  }
  if (pathname === '/api/capture/frame' && req.method === 'POST') return sendJson(res, 200, await capture.frame(await readRaw(req)));
  if (pathname === '/api/capture/handled' && req.method === 'POST') {
    capture.handle(JSON.parse(await readBody(req)).ids ?? []);
    return sendJson(res, 200, capture.state());
  }
  if (pathname === '/api/capture/lines' && req.method === 'POST') {
    const { lines = [], picture, people = [] } = JSON.parse(await readBody(req));
    return sendJson(res, 200, await capture.lines(lines, picture ? Buffer.from(picture, 'base64') : null, people));
  }
  if (pathname === '/api/capture/claim' && req.method === 'POST') {
    return sendJson(res, 200, { ids: capture.claim(JSON.parse(await readBody(req)).ids ?? []) });
  }
  if (pathname === '/api/capture/release' && req.method === 'POST') {
    capture.release(JSON.parse(await readBody(req)).ids ?? []);
    return sendJson(res, 200, capture.state());
  }
  if (pathname === '/api/capture/learn' && req.method === 'POST') {
    const { slot, species } = JSON.parse(await readBody(req));
    return sendJson(res, 200, await capture.learn(Number(slot), String(species ?? '')));
  }
  if (pathname === '/api/capture/reset' && req.method === 'POST') {
    await capture.reset();
    return sendJson(res, 200, capture.state());
  }
  if (pathname === '/api/capture' && req.method === 'GET') return sendJson(res, 200, { ...capture.state(), demo });
  return sendJson(res, 405, { error: 'method not allowed' });
}

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': MIME['.json'], 'cache-control': 'no-store', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

let saving = Promise.resolve();

async function handleRoster(req, res) {
  if (req.method === 'GET') {
    const [raw, mtime] = await Promise.all([readFile(dataFile, 'utf8'), mtimeOf(dataFile)]);
    return sendJson(res, 200, raw, { 'x-roster-mtime': mtime });
  }

  if (req.method === 'PUT') {
    const body = await readBody(req);
    // One save at a time: two tabs saving at once would both pass the check and the later one would drop the other's edit.
    const run = saving.then(async () => {
      const baseMtime = req.headers['x-base-mtime'];
      const currentMtime = await mtimeOf(dataFile);
      if (baseMtime && baseMtime !== currentMtime) {
        return sendJson(res, 409, { error: 'roster.json changed on disk since you loaded it' }, { 'x-roster-mtime': currentMtime });
      }

      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        return sendJson(res, 400, { error: 'invalid JSON' });
      }

      await snapshot(await readFile(dataFile, 'utf8'));
      parsed.updatedAt = new Date().toISOString();
      parsed.updatedBy = 'ui';
      const out = JSON.stringify(parsed, null, 2) + '\n';
      const tmp = `${dataFile}.tmp`;
      await writeFile(tmp, out);
      await rename(tmp, dataFile);
      return sendJson(res, 200, out, { 'x-roster-mtime': await mtimeOf(dataFile) });
    });
    saving = run.catch(() => {});
    return run;
  }

  return sendJson(res, 405, { error: 'method not allowed' });
}

async function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const file = path.join(publicDir, rel);
  if (!file.startsWith(publicDir)) {
    res.writeHead(403);
    return res.end();
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname === '/api/roster') return await handleRoster(req, res);
    if (pathname === '/api/roster/mtime') return sendJson(res, 200, { mtime: await mtimeOf(dataFile), app: await appVersion() });
    if (pathname.startsWith('/api/capture')) return await handleCapture(req, res, pathname);
    return await serveStatic(req, res);
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: String(err?.message ?? err) });
  }
});

// Bind all interfaces so a phone on the same Wi‑Fi can open the app (not only localhost).
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, () => {
  console.log(`VGC Team Builder running at http://localhost:${PORT}`);
  const lan = Object.values(networkInterfaces()).flat().find((i) => i?.family === 'IPv4' && !i.internal);
  if (lan) {
    console.log(`On your phone (same Wi‑Fi): http://${lan.address}:${PORT}`);
    console.log(`Camera page: http://${lan.address}:${PORT}/capture.html`);
  }
});
