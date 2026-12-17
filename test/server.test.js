'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGameServer, lanAddresses } = require('../server');

function listen(app, host = '0.0.0.0') {
  return new Promise((resolve) => app.server.listen(0, host, () => resolve(app.server.address().port)));
}

/** Reads Server-Sent Events until `until(msg)` returns true. */
async function readEvents(url, until, timeoutMs = 3000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const seen = [];
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    const decoder = new TextDecoder();
    let buf = '';
    for await (const chunk of res.body) {
      buf += decoder.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
        if (!data) continue;
        const msg = JSON.parse(data);
        seen.push(msg);
        if (until(msg)) return seen;
      }
    }
  } finally {
    clearTimeout(timer);
    ctrl.abort();
  }
  return seen;
}

const post = (base, path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async (r) => ({ status: r.status, body: await r.json() }));

test('players join over HTTP and receive live state', async (t) => {
  const app = createGameServer({ hostKey: 'secret' });
  const port = await listen(app);
  t.after(() => {
    app.server.closeAllConnections();
    app.server.close();
    app.game.dispose();
  });
  const base = `http://127.0.0.1:${port}`;

  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /play\.js/);
  assert.equal((await fetch(`${base}/host`)).status, 200);
  assert.equal((await fetch(`${base}/..%2fserver.js`)).status, 403, 'no escaping the public folder');

  const join = await post(base, '/api/join', { name: '  Priya  ', avatar: '🦌' });
  assert.equal(join.body.ok, true);
  const { pid } = join.body;

  const events = await readEvents(`${base}/api/stream?role=player&pid=${pid}`, (m) => m.t === 'state');
  const state = events.find((m) => m.t === 'state');
  assert.equal(state.me.name, 'Priya');
  assert.equal(state.me.head, true, 'first elf is Head Elf');
  assert.equal(state.phase, 'lobby');

  const hostEvents = await readEvents(`${base}/api/stream?role=host`, (m) => m.t === 'state');
  const host = hostEvents.find((m) => m.t === 'state');
  assert.equal(host.canControl, true, 'localhost can control');
  assert.equal(host.players.length, 1);
  assert.ok(host.joinUrls[0].startsWith('http://'));

  assert.equal((await post(base, '/api/action', { pid, action: { type: 'profile', answers: { wish: 'A sled' } } })).body.ok, true);
  assert.equal((await post(base, '/api/host', { action: { type: 'start' } })).body.ok, true);
  assert.equal(app.game.phase, 'intro');
  assert.equal((await post(base, '/api/action', { pid: 'nope', action: {} })).body.error, 'unknown');
  const bad = await fetch(`${base}/api/join`, { method: 'POST', body: '{not json' });
  assert.equal(bad.status, 400);
});

test('host controls are locked for other devices unless they have the key', async (t) => {
  const lan = lanAddresses()[0];
  if (!lan) {
    t.skip('no LAN address available');
    return;
  }
  const app = createGameServer({ hostKey: 'secret' });
  const port = await listen(app);
  t.after(() => {
    app.server.closeAllConnections();
    app.server.close();
    app.game.dispose();
  });
  const base = `http://${lan.address}:${port}`;
  const denied = await post(base, '/api/host', { action: { type: 'start' } });
  assert.equal(denied.status, 403);
  const events = await readEvents(`${base}/api/stream?role=host`, (m) => m.t === 'state');
  assert.equal(events.find((m) => m.t === 'state').canControl, false);
  const allowed = await post(base, '/api/host', { key: 'secret', action: { type: 'toggleRound', id: 'trivia' } });
  assert.equal(allowed.status, 200);
  assert.equal(app.game.enabled.trivia, false);
});
