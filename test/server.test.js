'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp, cleanName } = require('../server.js');

let server, base, dir;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arcade-'));
  server = createApp({ dataFile: path.join(dir, 'scores.json') });
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const post = body => fetch(base + '/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('leaderboard starts empty', async () => {
  const r = await fetch(base + '/api/scores?game=sufganiyah');
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).scores, []);
});

test('rejects bad scores', async () => {
  assert.equal((await post({ game: 'sufganiyah', name: 'x', score: -5 })).status, 400);
  assert.equal((await post({ game: 'sufganiyah', name: 'x', score: 1.5 })).status, 400);
  assert.equal((await post({ game: 'nope', name: 'x', score: 5 })).status, 400);
  assert.equal((await post({ game: 'sufganiyah', name: 'x', score: 5, night: 9 })).status, 400);
});

test('saves a score, ranks it and persists to disk', async () => {
  const r = await post({ game: 'sufganiyah', name: '  Noa <b> ', score: 120, night: 3 });
  assert.equal(r.status, 201);
  const j = await r.json();
  assert.equal(j.rank, 1);
  assert.equal(j.scores[0].name, 'Noa b');
  await server.flush();
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'scores.json'), 'utf8'));
  assert.equal(saved.sufganiyah[0].score, 120);
  // cooldown blocks rapid repeat posts from the same client
  assert.equal((await post({ game: 'sufganiyah', name: 'Avi', score: 50 })).status, 429);
});

test('serves pages but never server code or data', async () => {
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/sufganiyah.html')).status, 200);
  assert.equal((await fetch(base + '/server.js')).status, 404);
  const music = await fetch(base + '/assets/music.js');
  assert.equal(music.status, 200);
  assert.match(music.headers.get('content-type'), /javascript/);
  assert.equal((await fetch(base + '/test/server.test.js')).status, 404);
  assert.equal((await fetch(base + '/package.json')).status, 404);
  assert.equal((await fetch(base + '/%2e%2e/%2e%2e/etc/passwd')).status, 404);
});

test('cleanName trims and limits length', () => {
  assert.equal(cleanName(''), 'Anonymous');
  assert.equal(cleanName('a'.repeat(30)).length, 16);
});
