#!/usr/bin/env node
'use strict';

/*
 * Preview helper: fills the game with pretend elves who join and play along (roughly), so you can
 * try every screen before the party. They can't hear real people, so instructions shouted by
 * humans in Launch Control and real clues in the Reindeer Lineup are beyond them.
 *
 *   node bots.js [count] [url]        e.g.  node bots.js 9 http://localhost:3000
 */

const EventEmitter = require('events');
const { WORDS, EMOJI, AVATARS } = require('./src/content');
const { sortLetters } = require('./src/util');

const COUNT = Math.max(1, Math.min(20, Number(process.argv[2]) || 9));
const BASE = (process.argv[3] || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
const NAMES = ['Jingles', 'Sprinkles', 'Tinsel', 'Pudding', 'Snowdrop', 'Gingersnap', 'Twinkle', 'Cocoa', 'Mistle', 'Nutmeg',
  'Pinecone', 'Buttons', 'Frosty', 'Holly', 'Sugarplum', 'Peppermint', 'Cranberry', 'Marzipan', 'Chestnut', 'Noodle'];
const ANSWERS = ['A pony that can fly', 'Socks with my own face on them', 'Brussels sprouts, honestly', 'I can juggle satsumas',
  'Die Hard, every single year', 'We hide a pickle in the tree', 'A real reindeer', 'A log cabin in Lapland', 'A singing fish on a plaque',
  'Unlimited mince pies', 'I can whistle with a mouthful of crackers', 'A pet penguin'];
const WRONG = ['Frozen', 'Jingle Bells', 'Home Sweet Home', 'Santa', 'Christmas Tree', 'Die Hard 2', 'Snowman', 'The Holiday', 'Bad Santa', 'Grinchmas'];
const PALETTE = ['#1b1b1b', '#d62839', '#1f8a4c', '#2a6fdb', '#8b5a2b', '#f2a900'];

const bus = new EventEmitter();
bus.setMaxListeners(50);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

async function post(path, body) {
  try {
    const res = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return await res.json();
  } catch {
    return { ok: false, error: 'network' };
  }
}

async function stream(pid, onMessage) {
  for (;;) {
    try {
      const res = await fetch(`${BASE}/api/stream?role=player&pid=${encodeURIComponent(pid)}`);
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
          try {
            onMessage(JSON.parse(data));
          } catch {
            /* ignore malformed */
          }
        }
      }
    } catch {
      /* server restarting? */
    }
    await sleep(2000);
  }
}

class Bot {
  constructor(i) {
    this.i = i;
    this.name = `Bot ${NAMES[i % NAMES.length]}`;
    this.done = new Set();
    this.s = null;
  }

  async start() {
    const res = await post('/api/join', { name: this.name, avatar: AVATARS[(this.i * 5) % AVATARS.length] });
    if (!res.ok) {
      console.log(`  ✗ ${this.name}: ${res.error}`);
      return;
    }
    this.pid = res.pid;
    console.log(`  ✓ ${this.name} joined`);
    bus.on('shout', (text) => this.hear(text));
    stream(this.pid, (m) => {
      if (m.t === 'state' && !m.unknown) this.onState(m);
    });
  }

  act(action) { return post('/api/action', { pid: this.pid, action }); }

  once(key, delay, fn) {
    if (this.done.has(key)) return;
    this.done.add(key);
    setTimeout(fn, delay);
  }

  onState(s) {
    this.s = s;
    if (s.phase === 'lobby' || s.phase === 'intro') this.done = new Set([...this.done].filter((k) => k.startsWith('profile')));
    if (s.phase === 'lobby' && !s.me.profile.done) {
      this.once('profile', rand(1500, 5000), () => this.act({
        type: 'profile',
        answers: Object.fromEntries(s.me.profile.prompts.map((p, k) => [p.id, ANSWERS[(this.i * 2 + k) % ANSWERS.length]])),
      }));
    }
    if (s.phase !== 'round' || s.paused || !s.round) return;
    const r = s.round;
    const k = `${s.roundIndex}:`;
    switch (s.current.id) {
      case 'trivia':
        if (r.stage === 'question' && r.mine == null) {
          this.once(`${k}${r.num}`, rand(2000, 9000), () => this.act({ type: 'answer', choice: Math.floor(Math.random() * r.options.length) }));
        }
        break;
      case 'emoji':
        if (r.stage === 'puzzle') {
          this.once(`${k}${r.num}:w`, rand(4000, 25000), () => this.act({ type: 'guess', text: pick(WRONG) }));
          this.once(`${k}${r.num}:s`, rand(12000, 40000), () => {
            const p = EMOJI.find((e) => e.emoji === r.emoji);
            if (p && Math.random() < 0.3) this.act({ type: 'guess', text: p.answer });
          });
        }
        break;
      case 'scramble':
        if (r.letters) {
          this.once(`${k}w${r.seq}`, rand(6000, 18000), () => {
            const sorted = sortLetters(r.letters.join(''));
            const word = WORDS.find((w) => sortLetters(w) === sorted);
            if (word) this.act({ type: 'answer', seq: r.seq, text: word });
          });
        }
        break;
      case 'panel':
        this.controls = r.controls;
        if (r.instruction) this.once(`${k}i${r.instruction.id}`, rand(300, 1500), () => bus.emit('shout', r.instruction.text));
        break;
      case 'wishes':
        if (r.stage === 'vote' && !r.isAuthor && !r.mine && r.options && r.options.length) {
          this.once(`${k}v${r.num}`, rand(3000, 12000), () => this.act({ type: 'vote', target: pick(r.options).id }));
        }
        break;
      case 'perform':
        if (r.isPerformer && r.stage === 'ready') this.once(`${k}go${r.turn}`, rand(1500, 3000), () => this.act({ type: 'go' }));
        if (r.isPerformer && r.stage === 'perform') this.once(`${k}perf${r.turn}`, 0, () => this.perform(s.roundIndex, r.turn, r.mode));
        break;
      case 'lineup':
        if (r.stage === 'solving') {
          this.once(`${k}swap`, rand(4000, 20000), () => {
            const a = Math.floor(Math.random() * 9);
            this.act({ type: 'swap', a, b: (a + 1 + Math.floor(Math.random() * 8)) % 9 });
          });
        }
        break;
      default:
    }
  }

  /** Bots "hear" instructions shouted by other bots and work their own controls. */
  hear(text) {
    if (!this.controls || !this.s || !this.s.current || this.s.current.id !== 'panel') return;
    for (const c of this.controls) {
      if (!text.includes(c.name)) continue;
      setTimeout(() => {
        let action;
        if (c.type === 'button') action = { type: 'press', id: c.id };
        else if (c.type === 'toggle') action = { type: 'set', id: c.id, value: / ON$/.test(text) };
        else if (c.type === 'dial') action = { type: 'set', id: c.id, value: Number((text.match(/to (\d)$/) || [])[1]) };
        else {
          const m = text.match(/ to (.+)$/);
          action = { type: 'set', id: c.id, value: m && c.options.find((o) => o.toUpperCase() === m[1]) };
        }
        if (Math.random() < 0.9) this.act(action);
      }, rand(1200, 5000));
    }
  }

  stillPerforming(roundIndex, turn) {
    const s = this.s;
    return s && s.phase === 'round' && s.roundIndex === roundIndex && s.round && s.round.turn === turn && s.round.stage === 'perform';
  }

  async perform(roundIndex, turn, mode) {
    while (this.stillPerforming(roundIndex, turn)) {
      if (mode === 'draw') await this.scribble();
      await sleep(rand(6000, 12000));
      if (!this.stillPerforming(roundIndex, turn)) break;
      await this.act({ type: Math.random() < 0.75 ? 'got' : 'skip' });
    }
  }

  async scribble() {
    const sid = Math.random().toString(36).slice(2, 9);
    const color = pick(PALETTE);
    let x = rand(200, 800);
    let y = rand(150, 600);
    for (let b = 0; b < 8; b++) {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        x = Math.max(20, Math.min(980, x + rand(-45, 45)));
        y = Math.max(20, Math.min(730, y + rand(-40, 40)));
        pts.push(Math.round(x), Math.round(y));
      }
      await this.act({ type: 'draw', sid, color, w: 8, pts });
      await sleep(90);
    }
  }
}

(async () => {
  console.log(`🤖 Sending ${COUNT} pretend elves to ${BASE} (Ctrl+C to send them home)`);
  for (let i = 0; i < COUNT; i++) {
    await new Bot(i).start();
    await sleep(250);
  }
})();
