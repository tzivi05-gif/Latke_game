// Chanukah Arcade backend: serves the game pages and keeps a shared leaderboard.
// No dependencies. Run with `npm start` (or `node server.js`), then open http://localhost:3000
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const ROOT = __dirname;
const GAMES = new Set(['sufganiyah', 'latke', 'gelt', 'meno']);
const MAX_SCORE = 100000;
const KEEP_PER_GAME = 100;
const POST_COOLDOWN_MS = 2000;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
};

function cleanName(raw) {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return s || 'Anonymous';
}

function createApp({ dataFile = process.env.DATA_FILE || path.join(ROOT, 'data', 'scores.json') } = {}) {
  let board = {};
  try {
    board = JSON.parse(fs.readFileSync(dataFile, 'utf8')) || {};
  } catch (e) {
    board = {};
  }
  let writing = Promise.resolve();
  const lastPost = new Map();

  function save() {
    const snapshot = JSON.stringify(board, null, 1);
    writing = writing.then(async () => {
      await fsp.mkdir(path.dirname(dataFile), { recursive: true });
      const tmp = dataFile + '.tmp';
      await fsp.writeFile(tmp, snapshot);
      await fsp.rename(tmp, dataFile);
    }).catch(err => console.error('Could not save scores:', err.message));
    return writing;
  }

  const top = (game, n) => (board[game] || []).slice(0, n).map(({ name, score, night, at }) => ({ name, score, night, at }));

  function send(res, status, body, type = 'application/json; charset=utf-8') {
    const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
  }

  function readJson(req, limit = 2048) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', c => {
        size += c.length;
        if (size > limit) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); }
        else chunks.push(c);
      });
      req.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
        catch (e) { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
      });
      req.on('error', reject);
    });
  }

  async function api(req, res, url) {
    if (url.pathname === '/api/health') return send(res, 200, { ok: true });

    if (url.pathname !== '/api/scores') return send(res, 404, { error: 'Not found' });
    const game = url.searchParams.get('game') || 'sufganiyah';

    if (req.method === 'GET') {
      if (!GAMES.has(game)) return send(res, 400, { error: 'Unknown game' });
      const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 10));
      return send(res, 200, { game, scores: top(game, limit) });
    }

    if (req.method === 'POST') {
      const ip = req.socket.remoteAddress || '?';
      const t = Date.now();
      if (t - (lastPost.get(ip) || 0) < POST_COOLDOWN_MS) return send(res, 429, { error: 'Slow down a little' });
      let body;
      try { body = await readJson(req); } catch (e) { return send(res, e.status || 400, { error: e.message }); }
      const g = body.game || game;
      const score = body.score;
      const night = body.night ?? 1;
      if (!GAMES.has(g)) return send(res, 400, { error: 'Unknown game' });
      if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) return send(res, 400, { error: 'Score must be a whole number' });
      if (!Number.isInteger(night) || night < 1 || night > 8) return send(res, 400, { error: 'Night must be 1 to 8' });
      lastPost.set(ip, t);
      const entry = { name: cleanName(body.name), score, night, at: new Date(t).toISOString() };
      const list = (board[g] = board[g] || []);
      list.push(entry);
      list.sort((a, b) => b.score - a.score || a.at.localeCompare(b.at));
      list.length = Math.min(list.length, KEEP_PER_GAME);
      const idx = list.indexOf(entry);
      await save();
      return send(res, 201, { rank: idx === -1 ? null : idx + 1, scores: top(g, 10) });
    }

    res.setHeader('Allow', 'GET, POST');
    return send(res, 405, { error: 'Method not allowed' });
  }

  async function staticFile(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', 'text/plain');
    let rel;
    try { rel = decodeURIComponent(url.pathname); } catch (e) { return send(res, 400, 'Bad request', 'text/plain'); }
    if (rel === '/') rel = '/index.html';
    const file = path.normalize(path.join(ROOT, rel));
    const ext = path.extname(file).toLowerCase();
    // Only plain page/asset files at the project root or in assets/ are public: never server code, data or dotfiles.
    const inRoot = path.dirname(file) === ROOT || file.startsWith(path.join(ROOT, 'assets') + path.sep);
    if (!inRoot || !TYPES[ext] || path.basename(file).startsWith('.')) return send(res, 404, 'Not found', 'text/plain');
    // Scripts are only served from assets/, so server code at the root is never public.
    if (ext === '.js' && !file.startsWith(path.join(ROOT, 'assets') + path.sep)) return send(res, 404, 'Not found', 'text/plain');
    try {
      const data = await fsp.readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[ext], 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch (e) {
      send(res, 404, 'Not found', 'text/plain');
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else await staticFile(req, res, url);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) send(res, 500, { error: 'Server error' });
    }
  });
  server.flush = () => writing;
  return server;
}

module.exports = { createApp, cleanName };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, () => console.log(`Chanukah Arcade running at http://localhost:${port}`));
}
