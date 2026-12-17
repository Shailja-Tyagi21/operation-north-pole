#!/usr/bin/env node
'use strict';

/*
 * Operation North Pole: zero-dependency game server.
 *   GET  /            phone client         GET  /host        big-screen client
 *   GET  /api/stream  live updates (Server-Sent Events)
 *   POST /api/join    POST /api/action    POST /api/host
 * Host controls are accepted from this computer (localhost) or with ?key=<HOST_KEY>.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { Game } = require('./src/game');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};
const MAX_BODY = 128 * 1024;

function lanAddresses() {
  const found = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if ((a.family === 'IPv4' || a.family === 4) && !a.internal) found.push({ name, address: a.address });
    }
  }
  const score = ({ name, address }) => {
    let s = 0;
    if (/^192\.168\./.test(address)) s += 3;
    else if (/^10\./.test(address)) s += 2;
    else if (/^172\.(1[6-9]|2\d|3[01])\./.test(address)) s += 1;
    if (/^(en0|en1|eth0|wlan0|wlp|wl|Wi-?Fi|Ethernet)/i.test(name)) s += 2;
    if (/^(utun|tun|tap|bridge|vbox|vmnet|docker|veth|awdl|llw|zt|tailscale)/i.test(name)) s -= 5;
    if (/^169\.254\./.test(address)) s -= 10;
    return s;
  };
  return found.sort((x, y) => score(y) - score(x));
}

function isLoopback(req) {
  const a = req.socket.remoteAddress || '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

function createGameServer({ game = new Game(), hostKey = process.env.HOST_KEY || crypto.randomBytes(4).toString('hex'), publicUrl = process.env.PUBLIC_URL } = {}) {
  const clients = new Set();
  let port = 0;
  let flushTimer = null;
  let urlCache = { at: 0, urls: [] };

  const canHost = (req, key) => isLoopback(req) || (!!key && key === hostKey);

  function joinUrls() {
    if (publicUrl) return [publicUrl.replace(/\/?$/, '/')];
    if (Date.now() - urlCache.at > 10000) {
      urlCache = { at: Date.now(), urls: lanAddresses().map((a) => `http://${a.address}:${port}/`) };
    }
    return urlCache.urls.length ? urlCache.urls : [`http://localhost:${port}/`];
  }

  function write(client, payload) {
    try {
      client.res.write(`data: ${payload}\n\n`);
    } catch {
      /* the close handler cleans up */
    }
  }

  function sendState(client, force) {
    const view = client.role === 'host'
      ? { ...hostView(), canControl: client.canControl }
      : game.playerView(client.pid);
    const body = JSON.stringify(view);
    if (!force && body === client.last) return;
    client.last = body;
    write(client, JSON.stringify({ t: 'state', clock: game.now(), ...view }));
  }

  let hostCache = null;
  function hostView() {
    if (!hostCache) hostCache = { ...game.hostView(), joinUrls: joinUrls() };
    return hostCache;
  }

  function flush() {
    flushTimer = null;
    hostCache = null;
    for (const c of clients) sendState(c, false);
  }

  game.on('change', () => {
    if (!flushTimer) flushTimer = setTimeout(flush, 15);
  });
  game.on('sfx', (name) => {
    const msg = JSON.stringify({ t: 'sfx', name });
    for (const c of clients) if (c.role === 'host') write(c, msg);
  });
  game.on('draw', (data) => {
    const msg = JSON.stringify({ t: 'draw', ...data });
    for (const c of clients) write(c, msg);
  });

  const heartbeat = setInterval(() => {
    const msg = JSON.stringify({ t: 'clock', clock: game.now(), paused: game.paused });
    for (const c of clients) write(c, msg);
  }, 10000);
  heartbeat.unref();

  function openStream(req, res, url) {
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'player';
    const pid = role === 'player' ? url.searchParams.get('pid') || '' : '';
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    req.socket.setNoDelay(true);
    req.socket.setTimeout(0);
    res.write('retry: 2000\n\n');
    const client = { res, role, pid, last: '', canControl: role === 'host' && canHost(req, url.searchParams.get('key')) };
    clients.add(client);
    if (pid) game.setConnected(pid, +1);
    sendState(client, true);
    const strokes = game.drawSync();
    if (strokes.length) write(client, JSON.stringify({ t: 'draw', op: 'sync', strokes }));
    req.on('close', () => {
      clients.delete(client);
      if (pid) game.setConnected(pid, -1);
    });
  }

  function sendJson(res, status, data) {
    res.writeHead(status, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  }

  function readBody(req, done) {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        done(null, chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (err) {
        done(err);
      }
    });
  }

  function serveFile(res, file) {
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  }

  const server = http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }
    const p = url.pathname;

    if (req.method === 'GET' || req.method === 'HEAD') {
      if (p === '/' || p === '/play') return serveFile(res, path.join(PUBLIC_DIR, 'play.html'));
      if (p === '/host') return serveFile(res, path.join(PUBLIC_DIR, 'host.html'));
      if (p === '/api/stream') return openStream(req, res, url);
      if (p === '/api/health') return sendJson(res, 200, { ok: true, players: game.players.size, phase: game.phase });
      let file;
      try {
        file = path.normalize(path.join(PUBLIC_DIR, decodeURIComponent(p)));
      } catch {
        file = '';
      }
      if (!file.startsWith(PUBLIC_DIR + path.sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      return serveFile(res, file);
    }

    if (req.method === 'POST') {
      return readBody(req, (err, body) => {
        if (err || !body || typeof body !== 'object') return sendJson(res, 400, { ok: false, error: 'Bad request' });
        try {
          if (p === '/api/join') return sendJson(res, 200, game.join(body));
          if (p === '/api/action') return sendJson(res, 200, game.playerAction(String(body.pid || ''), body.action));
          if (p === '/api/host') {
            if (!canHost(req, body.key)) return sendJson(res, 403, { ok: false, error: 'This screen is view-only. Use the big screen on the host computer.' });
            return sendJson(res, 200, game.hostAction(body.action));
          }
          return sendJson(res, 404, { ok: false, error: 'Not found' });
        } catch (e) {
          console.error('[api]', p, e);
          return sendJson(res, 500, { ok: false, error: 'Something went wrong on the server.' });
        }
      });
    }

    res.writeHead(405);
    res.end();
  });

  server.on('listening', () => {
    port = server.address().port;
    urlCache.at = 0;
  });
  server.on('close', () => clearInterval(heartbeat));

  return { server, game, hostKey, joinUrls, clients };
}

if (require.main === module) {
  const wanted = Number(process.env.PORT) || 3000;
  const app = createGameServer();
  let tryPort = wanted;
  app.server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && tryPort < wanted + 20) {
      tryPort++;
      setTimeout(() => app.server.listen(tryPort, '0.0.0.0'), 50);
      return;
    }
    console.error(err);
    process.exit(1);
  });
  app.server.on('listening', () => {
    const port = app.server.address().port;
    const urls = app.joinUrls();
    const line = '─'.repeat(64);
    console.log(`\n🎄  OPERATION NORTH POLE is running!\n${line}`);
    console.log(`  📺  Big screen (open on THIS computer):  http://localhost:${port}/host`);
    console.log(`  📱  Players join on their phones:       ${urls[0]}`);
    if (urls.length > 1) console.log(`      (other addresses: ${urls.slice(1).join('  ')})`);
    console.log(`  🔑  Control from another device:        ${urls[0].replace(/\/$/, '')}/host?key=${app.hostKey}`);
    console.log(`${line}\n  Phones must be on the same Wi-Fi as this computer. Press Ctrl+C to stop.\n`);
  });
  app.server.listen(tryPort, '0.0.0.0');
}

module.exports = { createGameServer, lanAddresses };
