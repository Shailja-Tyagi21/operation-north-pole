'use strict';

const { PANEL_NAMES, MODE_SETS } = require('../content');
const { shuffle, pick } = require('../util');

const WARMUP_MS = 12000;
const PLAY_MS = 150000;
const COOLDOWN_MS = 900;
const TIME_START = 15000;
const TIME_END = 9000;
const FLASH_MS = 1500;
const PER_PLAYER_GOAL = 7;

class Panel {
  constructor(game) {
    this.game = game;
    this.controls = [];
    this.byId = new Map();
    this.instr = new Map();
    this.cooldown = new Map();
    this.flash = new Map();
    this.names = shuffle(PANEL_NAMES);
    this.done = 0;
    this.failed = 0;
    this.feed = [];
    this.seq = 0;
  }

  start() {
    const players = this.game.connectedPlayers();
    const perPlayer = players.length <= 3 ? 5 : players.length >= 14 ? 3 : 4;
    for (const p of players) for (let i = 0; i < perPlayer; i++) this.addControl(p.id);
    this.goal = Math.max(12, players.length * PER_PLAYER_GOAL);
    this.stage = 'warmup';
    this.duration = WARMUP_MS;
    this.deadline = this.game.now() + WARMUP_MS;
    this.game.changed();
  }

  addControl(owner) {
    const name = this.names[this.controls.length % this.names.length];
    const r = Math.random();
    let c;
    if (r < 0.3) c = { type: 'button' };
    else if (r < 0.6) c = { type: 'toggle', value: Math.random() < 0.5 };
    else if (r < 0.85) c = { type: 'dial', min: 1, max: 5, value: 1 + Math.floor(Math.random() * 5) };
    else {
      const options = pick(MODE_SETS);
      c = { type: 'mode', options, value: pick(options) };
    }
    Object.assign(c, { id: `c${this.controls.length + 1}`, owner, name });
    this.controls.push(c);
    this.byId.set(c.id, c);
  }

  begin(now) {
    this.stage = 'play';
    this.startedAt = now;
    this.duration = PLAY_MS;
    this.deadline = now + PLAY_MS;
    this.game.sfx('go');
    this.game.changed();
  }

  tick(now) {
    if (this.stage === 'warmup') {
      if (now >= this.deadline) this.begin(now);
      return;
    }
    if (now >= this.deadline) {
      this.instr.clear();
      this.game.endRound();
      return;
    }
    for (const [pid] of this.instr) {
      if (!this.game.isConnected(pid)) {
        this.instr.delete(pid);
        this.game.changed();
      }
    }
    for (const p of this.game.connectedPlayers()) {
      if (!this.controls.some((c) => c.owner === p.id)) {
        for (let i = 0; i < 3; i++) this.addControl(p.id);
        this.game.changed();
      }
      const ins = this.instr.get(p.id);
      if (ins && now >= ins.expiresAt) {
        this.failed++;
        this.instr.delete(p.id);
        this.cooldown.set(p.id, now + COOLDOWN_MS);
        this.flash.set(p.id, { kind: 'fail', at: now });
        this.pushFeed({ ok: false, text: ins.text });
        this.game.changed();
      }
      if (!this.instr.has(p.id) && now >= (this.cooldown.get(p.id) || 0)) this.issue(p.id, now);
    }
  }

  issue(pid, now) {
    const targeted = new Set([...this.instr.values()].map((i) => i.controlId));
    const free = this.controls.filter((c) => !targeted.has(c.id) && this.game.isConnected(c.owner));
    if (!free.length) return;
    const others = free.filter((c) => c.owner !== pid);
    const c = pick(others.length && Math.random() < 0.85 ? others : free);
    let target;
    let text;
    switch (c.type) {
      case 'button':
        target = 'press';
        text = `${pick(['Press', 'Hit', 'Smash', 'Tap'])} the ${c.name}!`;
        break;
      case 'toggle':
        target = !c.value;
        text = `Turn the ${c.name} ${target ? 'ON' : 'OFF'}`;
        break;
      case 'dial':
        target = pick([1, 2, 3, 4, 5].filter((v) => v !== c.value));
        text = `Set the ${c.name} to ${target}`;
        break;
      default:
        target = pick(c.options.filter((o) => o !== c.value));
        text = `Switch the ${c.name} to ${target.toUpperCase()}`;
    }
    const progress = Math.min(1, (now - this.startedAt) / PLAY_MS);
    const dur = Math.round(TIME_START - (TIME_START - TIME_END) * progress);
    this.instr.set(pid, { id: ++this.seq, controlId: c.id, target, text, expiresAt: now + dur, dur });
    this.game.changed();
  }

  pushFeed(item) {
    this.feed.unshift(item);
    this.feed.length = Math.min(this.feed.length, 6);
  }

  operate(c, value, doer) {
    if (this.stage !== 'play') return;
    const now = this.game.now();
    for (const [holder, ins] of this.instr) {
      if (ins.controlId !== c.id || ins.target !== value) continue;
      this.done++;
      this.instr.delete(holder);
      this.cooldown.set(holder, now + COOLDOWN_MS);
      this.flash.set(holder, { kind: 'done', at: now });
      const d = this.game.player(doer);
      const h = this.game.player(holder);
      if (d) d.stats.panelDone++;
      if (h) h.stats.panelCalls++;
      this.pushFeed({ ok: true, text: ins.text, by: doer });
      this.game.sfx(this.done === this.goal ? 'fanfare' : 'ding');
    }
  }

  playerAction(pid, a) {
    const c = this.byId.get(a.id);
    if (!c || c.owner !== pid) return { ok: false };
    if (a.type === 'press' && c.type === 'button') {
      this.operate(c, 'press', pid);
    } else if (a.type === 'set') {
      if (c.type === 'toggle') c.value = !!a.value;
      else if (c.type === 'dial') {
        const v = Number(a.value);
        if (!Number.isInteger(v) || v < c.min || v > c.max) return { ok: false };
        c.value = v;
      } else if (c.type === 'mode') {
        if (!c.options.includes(a.value)) return { ok: false };
        c.value = a.value;
      } else return { ok: false };
      this.operate(c, c.value, pid);
    } else return { ok: false };
    this.game.changed();
    return { ok: true };
  }

  hostAction(a) {
    if (a.type === 'next' && this.stage === 'warmup') this.begin(this.game.now());
  }

  hostControls() { return this.stage === 'warmup' ? [{ label: 'Launch now', action: { type: 'next' } }] : []; }

  hostView() {
    return {
      stage: this.stage, deadline: this.deadline, duration: this.duration, done: this.done, goal: this.goal, failed: this.failed,
      feed: this.feed.map((f) => {
        const p = f.by ? this.game.player(f.by) : null;
        return { ok: f.ok, text: f.text, name: p ? p.name : null, avatar: p ? p.avatar : null };
      }),
    };
  }

  playerView(pid) {
    const ins = this.instr.get(pid);
    const flash = this.flash.get(pid);
    return {
      stage: this.stage, deadline: this.deadline, duration: this.duration, done: this.done, goal: this.goal,
      instruction: ins ? { id: ins.id, text: ins.text, expiresAt: ins.expiresAt, dur: ins.dur } : null,
      flash: flash ? { kind: flash.kind, until: flash.at + FLASH_MS } : null,
      controls: this.controls.filter((c) => c.owner === pid).map((c) => ({
        id: c.id, name: c.name, type: c.type, value: c.value, options: c.options, min: c.min, max: c.max,
      })),
    };
  }

  result() {
    const spirit = Math.min(100, Math.round((100 * this.done) / this.goal));
    return { spirit, highlights: [`${this.done} instructions completed (goal: ${this.goal})`, `${this.failed} missed in the chaos`] };
  }
}

module.exports = {
  id: 'panel',
  title: 'Sleigh Launch Control',
  kind: 'Shout-out chaos',
  icon: '🚀',
  minutes: 4,
  blurb: 'Every phone becomes a sleigh control panel. Shout instructions to each other!',
  howTo: [
    'Every phone becomes part of the sleigh’s control panel, with its own switches, dials and buttons.',
    'Your phone shows an INSTRUCTION, but that control is usually on SOMEONE ELSE’s phone. Shout it out!',
    'If you hear one of YOUR controls called, do it fast! Instructions run out of time.',
  ],
  playerHowTo: [
    'Read your instruction OUT LOUD. It’s probably someone else’s control!',
    'Listen for the names of YOUR controls and work them fast.',
  ],
  create: (game) => new Panel(game),
};
