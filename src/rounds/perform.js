'use strict';

const { ACT_PROMPTS, DRAW_PROMPTS, HUM_PROMPTS } = require('../content');
const { shuffle } = require('../util');

const MODES = {
  act: { label: 'Act it out', icon: '🎭', verb: 'acting', ms: 45000, rule: 'No talking and no sounds, just actions!' },
  draw: { label: 'Draw it', icon: '🎨', verb: 'drawing', ms: 60000, rule: 'No letters or numbers!' },
  hum: { label: 'Hum it', icon: '🎵', verb: 'humming', ms: 45000, rule: 'Hum the tune. No words allowed!' },
};
const READY_MS = 20000;
const OFFLINE_SKIP_MS = 4000;
const END_MS = 4500;
const MAX_TURNS = 12;
const PALETTE = ['#1b1b1b', '#d62839', '#1f8a4c', '#2a6fdb', '#8b5a2b', '#f2a900'];
const MAX_POINTS = 40000;

class Perform {
  constructor(game) {
    this.game = game;
    this.decks = { act: shuffle(ACT_PROMPTS), draw: shuffle(DRAW_PROMPTS), hum: shuffle(HUM_PROMPTS) };
    this.deckIndex = { act: 0, draw: 0, hum: 0 };
    this.total = 0;
    this.strokes = new Map();
    this.points = 0;
  }

  start() {
    const players = shuffle(this.game.connectedPlayers()).slice(0, MAX_TURNS);
    const modes = shuffle(Object.keys(MODES));
    this.turns = players.map((p, i) => ({ pid: p.id, mode: modes[i % modes.length], got: 0, skipped: 0 }));
    this.goal = Math.max(4, this.turns.length * 2);
    if (!this.turns.length) {
      this.game.endRound();
      return;
    }
    this.beginTurn(0);
  }

  turn() { return this.turns[this.turnIndex]; }

  beginTurn(i) {
    this.turnIndex = i;
    this.stage = 'ready';
    this.prompt = null;
    this.readySince = this.game.now();
    this.duration = READY_MS;
    this.deadline = this.readySince + READY_MS;
    this.clearDrawing();
    this.game.changed();
  }

  drawPrompt(mode) {
    const deck = this.decks[mode];
    return deck[this.deckIndex[mode]++ % deck.length];
  }

  go() {
    const t = this.turn();
    this.stage = 'perform';
    this.prompt = this.drawPrompt(t.mode);
    this.duration = MODES[t.mode].ms;
    this.deadline = this.game.now() + this.duration;
    this.game.sfx('go');
    this.game.changed();
  }

  endTurn() {
    this.stage = 'turnEnd';
    this.prompt = null;
    this.duration = END_MS;
    this.deadline = this.game.now() + END_MS;
    this.game.sfx('whoosh');
    this.game.changed();
  }

  nextTurn() {
    if (this.turnIndex + 1 < this.turns.length) this.beginTurn(this.turnIndex + 1);
    else this.game.endRound();
  }

  tick(now) {
    if (this.stage === 'ready') {
      const offline = !this.game.isConnected(this.turn().pid);
      if (offline && now - this.readySince >= OFFLINE_SKIP_MS) this.nextTurn();
      else if (now >= this.deadline) this.go();
    } else if (now >= this.deadline) {
      if (this.stage === 'perform') this.endTurn();
      else this.nextTurn();
    }
  }

  clearDrawing() {
    if (this.strokes.size) this.game.draw({ op: 'clear' });
    this.strokes = new Map();
    this.points = 0;
  }

  addStroke(a) {
    const sid = String(a.sid || '').slice(0, 16);
    const pts = Array.isArray(a.pts) ? a.pts.slice(0, 600) : [];
    if (!sid || pts.length < 2 || pts.length % 2) return;
    if (!pts.every((n) => Number.isFinite(n) && n >= 0 && n <= 1000)) return;
    if (this.points + pts.length / 2 > MAX_POINTS) return;
    const clean = pts.map((n) => Math.round(n));
    let s = this.strokes.get(sid);
    if (!s) {
      s = { sid, color: PALETTE.includes(a.color) ? a.color : PALETTE[0], w: Math.max(2, Math.min(40, Number(a.w) || 8)), pts: [] };
      this.strokes.set(sid, s);
    }
    s.pts.push(...clean);
    this.points += clean.length / 2;
    this.game.draw({ op: 'add', sid, color: s.color, w: s.w, pts: clean });
  }

  playerAction(pid, a) {
    const t = this.turn();
    if (!t || pid !== t.pid) return { ok: false };
    switch (a.type) {
      case 'go':
        if (this.stage === 'ready') this.go();
        return { ok: true };
      case 'got':
      case 'skip': {
        if (this.stage !== 'perform') return { ok: false };
        if (a.type === 'got') {
          t.got++;
          this.total++;
          const p = this.game.player(pid);
          if (p) p.stats.perform++;
          this.game.sfx('correct');
        } else {
          t.skipped++;
          this.game.sfx('skip');
        }
        this.prompt = this.drawPrompt(t.mode);
        this.clearDrawing();
        this.game.changed();
        return { ok: true };
      }
      case 'draw':
        if (this.stage === 'perform' && t.mode === 'draw') this.addStroke(a);
        return { ok: true };
      case 'clear':
        if (this.stage === 'perform') this.clearDrawing();
        return { ok: true };
      default:
        return { ok: false };
    }
  }

  hostAction(a) {
    if (a.type !== 'next') return;
    if (this.stage === 'ready') this.go();
    else if (this.stage === 'perform') this.endTurn();
    else this.nextTurn();
  }

  hostControls() {
    if (this.stage === 'ready') return [{ label: 'Start turn', action: { type: 'next' } }];
    if (this.stage === 'perform') return [{ label: 'End turn', action: { type: 'next' } }];
    return [{ label: this.turnIndex + 1 < this.turns.length ? 'Next performer' : 'Finish challenge', action: { type: 'next' } }];
  }

  drawSync() {
    return [...this.strokes.values()];
  }

  view() {
    const t = this.turn();
    const next = this.turns[this.turnIndex + 1];
    return {
      stage: this.stage, turn: this.turnIndex + 1, of: this.turns.length, mode: t.mode, modeInfo: MODES[t.mode],
      performer: this.game.publicPlayer(this.game.player(t.pid)), performerOnline: this.game.isConnected(t.pid),
      got: t.got, skipped: t.skipped, total: this.total, goal: this.goal,
      deadline: this.deadline, duration: this.duration,
      upNext: next ? { ...this.game.publicPlayer(this.game.player(next.pid)), mode: next.mode, modeInfo: MODES[next.mode] } : null,
    };
  }

  hostView() { return this.view(); }

  playerView(pid) {
    const v = this.view();
    v.isPerformer = pid === this.turn().pid;
    if (v.isPerformer && this.stage === 'perform') {
      v.prompt = this.prompt;
      v.palette = PALETTE;
    }
    return v;
  }

  result() {
    const spirit = Math.min(100, Math.round((100 * this.total) / this.goal));
    const best = this.turns.slice().sort((a, b) => b.got - a.got)[0];
    const star = best && best.got ? this.game.player(best.pid) : null;
    return {
      spirit,
      highlights: [`${this.total} prompts guessed (goal: ${this.goal})`].concat(star ? [`Best turn: ${star.name} with ${best.got}!`] : []),
    };
  }
}

module.exports = {
  id: 'perform',
  title: 'Reindeer Games',
  kind: 'Act · Draw · Hum',
  icon: '🎭',
  minutes: 11,
  blurb: 'Take turns acting, drawing or humming while the team shouts guesses.',
  howTo: [
    'Everyone takes one turn as the performer: 🎭 ACT IT OUT, 🎨 DRAW IT on your phone, or 🎵 HUM IT.',
    'Only the performer sees the secret prompt. Everyone else shouts out guesses!',
    'Performers: tap ✅ when someone gets it, or ⏭ to skip. Fit in as many as you can!',
  ],
  playerHowTo: [
    'When it’s your turn, your phone shows the secret prompt. Act, draw or hum it!',
    'Tap ✅ when the team guesses it. Everyone else: shout your guesses!',
  ],
  create: (game) => new Perform(game),
  MODES,
};
