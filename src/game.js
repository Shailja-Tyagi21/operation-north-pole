'use strict';

const EventEmitter = require('events');
const ROUNDS = require('./rounds');
const C = require('./content');
const { randomId, cleanText, shuffle, pick } = require('./util');

const MAX_PLAYERS = 24;
const OFFLINE_GRACE_MS = 8000;

const freshStats = () => ({ trivia: 0, emoji: 0, words: 0, panelDone: 0, panelCalls: 0, wishes: 0, perform: 0, lineup: 0 });
const promptText = (id) => (C.PROFILE_PROMPTS.find((p) => p.id === id) || { text: '' }).text;

/**
 * The whole game state machine. Phases: lobby → intro → (roundIntro → round → roundResult)* → finale.
 * Emits 'change' (state changed), 'sfx' (sound cue for the big screen) and 'draw' (live drawing strokes).
 */
class Game extends EventEmitter {
  constructor(options = {}) {
    super();
    this.clock = options.clock || Date.now;
    this.players = new Map();
    this.joinCount = 0;
    this.headElf = null;
    this.enabled = Object.fromEntries(ROUNDS.map((r) => [r.id, true]));
    this.paused = false;
    this.pausedAt = 0;
    this.pausedTotal = 0;
    this.round = null;
    this.resetProgress();
    if (options.tickMs !== 0) {
      this.interval = setInterval(() => this.tick(), options.tickMs || 200);
      if (this.interval.unref) this.interval.unref();
    }
  }

  dispose() {
    clearInterval(this.interval);
    for (const p of this.players.values()) clearTimeout(p.offTimer);
  }

  /** Game time: stands still while paused, so every round timer pauses for free. */
  now() {
    return (this.paused ? this.pausedAt : this.clock()) - this.pausedTotal;
  }

  changed() { this.emit('change'); }
  sfx(name) { this.emit('sfx', name); }
  draw(msg) { this.emit('draw', msg); }

  resetProgress() {
    if (this.round && this.round.dispose) this.round.dispose();
    this.phase = 'lobby';
    this.plan = [];
    this.roundIndex = -1;
    this.round = null;
    this.results = [];
    this.finale = null;
    this.setPaused(false, true);
    for (const p of this.players.values()) p.stats = freshStats();
  }

  setPaused(value, silent) {
    const want = !!value;
    if (want === this.paused) return;
    if (want) {
      this.pausedAt = this.clock();
      this.paused = true;
    } else {
      this.pausedTotal += this.clock() - this.pausedAt;
      this.paused = false;
    }
    if (!silent) {
      this.sfx(want ? 'pause' : 'resume');
      this.changed();
    }
  }

  // ---------------------------------------------------------------- players

  join({ pid, name, avatar } = {}) {
    let p = pid ? this.players.get(pid) : null;
    const cleanName = cleanText(name, 18);
    if (!cleanName) return { ok: false, error: 'Please enter your name.' };
    const av = C.AVATARS.includes(avatar) ? avatar : pick(C.AVATARS);
    if (!p) {
      if (this.players.size >= MAX_PLAYERS) return { ok: false, error: `The sleigh is full! (max ${MAX_PLAYERS} elves)` };
      const n = this.joinCount++;
      const L = C.PROFILE_PROMPTS.length;
      p = {
        id: randomId(), name: '', avatar: av, seq: n, conns: 0, online: true, offTimer: null,
        profile: { prompts: [C.PROFILE_PROMPTS[n % L].id, C.PROFILE_PROMPTS[(n + 3) % L].id], answers: {}, done: false },
        stats: freshStats(),
      };
      this.players.set(p.id, p);
      if (!this.headElf || !this.players.has(this.headElf)) this.headElf = p.id;
      this.scheduleOffline(p);
      this.sfx('join');
    }
    p.name = this.uniqueName(cleanName, p.id);
    p.avatar = av;
    this.changed();
    return { ok: true, pid: p.id };
  }

  uniqueName(name, selfId) {
    const taken = new Set([...this.players.values()].filter((p) => p.id !== selfId).map((p) => p.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let i = 2; ; i++) {
      const candidate = `${name.slice(0, 15)} ${i}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }

  scheduleOffline(p) {
    clearTimeout(p.offTimer);
    p.offTimer = setTimeout(() => {
      p.offTimer = null;
      if (p.conns === 0 && p.online) {
        p.online = false;
        this.changed();
      }
    }, OFFLINE_GRACE_MS);
    if (p.offTimer.unref) p.offTimer.unref();
  }

  /** Called by the server when a player's live stream opens (+1) or closes (-1). */
  setConnected(pid, delta) {
    const p = this.players.get(pid);
    if (!p) return;
    p.conns = Math.max(0, p.conns + delta);
    if (p.conns > 0) {
      clearTimeout(p.offTimer);
      p.offTimer = null;
      if (!p.online) {
        p.online = true;
        this.changed();
      }
    } else {
      this.scheduleOffline(p);
    }
  }

  removePlayer(pid) {
    const p = this.players.get(pid);
    if (!p) return;
    clearTimeout(p.offTimer);
    this.players.delete(pid);
    if (this.headElf === pid) {
      const next = this.connectedPlayers()[0] || [...this.players.values()][0];
      this.headElf = next ? next.id : null;
    }
    this.changed();
  }

  connectedPlayers() {
    return [...this.players.values()].filter((p) => p.online).sort((a, b) => a.seq - b.seq);
  }

  isConnected(pid) {
    const p = this.players.get(pid);
    return !!(p && p.online);
  }

  player(pid) { return (pid && this.players.get(pid)) || null; }

  publicPlayer(p) { return p ? { id: p.id, name: p.name, avatar: p.avatar } : null; }

  roster() {
    return [...this.players.values()].sort((a, b) => a.seq - b.seq).map((p) => ({
      id: p.id, name: p.name, avatar: p.avatar, online: p.online, head: p.id === this.headElf, profiled: p.profile.done,
    }));
  }

  saveProfile(p, answers, skip) {
    if (!skip && answers && typeof answers === 'object') {
      for (const id of p.profile.prompts) {
        const v = cleanText(answers[id], 80);
        if (v) p.profile.answers[id] = v;
        else delete p.profile.answers[id];
      }
    }
    p.profile.done = true;
    this.changed();
    return { ok: true };
  }

  // ---------------------------------------------------------------- actions

  playerAction(pid, action) {
    const p = this.players.get(pid);
    if (!p) return { ok: false, error: 'unknown' };
    const a = action && typeof action === 'object' ? action : {};
    if (a.type === 'profile') return this.saveProfile(p, a.answers, a.skip);
    if (a.type === 'host') {
      if (pid !== this.headElf) return { ok: false, error: 'Only the Head Elf can do that.' };
      return this.hostAction(a.action);
    }
    if (this.paused) return { ok: false, error: 'paused' };
    if (this.phase === 'round' && this.round) return this.round.playerAction(pid, a) || { ok: true };
    return { ok: false };
  }

  hostAction(action) {
    const a = action && typeof action === 'object' ? action : {};
    switch (a.type) {
      case 'start': return this.start();
      case 'next': return this.advance();
      case 'pause':
        if (this.phase !== 'lobby' && this.phase !== 'finale') this.setPaused(a.value === undefined ? !this.paused : a.value);
        return { ok: true };
      case 'endRound':
        if (this.phase === 'round') this.finishRound();
        return { ok: true };
      case 'round':
        if (this.phase === 'round' && this.round && !this.paused) {
          this.round.hostAction(a.action || {});
          this.changed();
        }
        return { ok: true };
      case 'kick':
        this.removePlayer(a.pid);
        return { ok: true };
      case 'headElf':
        if (this.players.has(a.pid)) {
          this.headElf = a.pid;
          this.changed();
        }
        return { ok: true };
      case 'toggleRound':
        if (this.phase === 'lobby' && a.id in this.enabled) {
          this.enabled[a.id] = !this.enabled[a.id];
          this.changed();
        }
        return { ok: true };
      case 'restart':
        this.resetProgress();
        this.changed();
        return { ok: true };
      default:
        return { ok: false, error: 'Unknown action' };
    }
  }

  enabledRounds() { return ROUNDS.filter((r) => this.enabled[r.id]); }

  start() {
    if (this.phase !== 'lobby') return { ok: false };
    const plan = this.enabledRounds();
    if (!plan.length) return { ok: false, error: 'Switch on at least one challenge.' };
    if (!this.players.size) return { ok: false, error: 'Wait for at least one elf to join.' };
    this.plan = plan;
    this.results = [];
    for (const p of this.players.values()) p.stats = freshStats();
    this.phase = 'intro';
    this.sfx('start');
    this.changed();
    return { ok: true };
  }

  advance() {
    if (this.paused) {
      this.setPaused(false);
      return { ok: true };
    }
    switch (this.phase) {
      case 'lobby': return this.start();
      case 'intro': this.enterRoundIntro(0); break;
      case 'roundIntro': this.startRound(); break;
      case 'round':
        if (this.round) this.round.hostAction({ type: 'next' });
        this.changed();
        break;
      case 'roundResult':
        if (this.roundIndex + 1 < this.plan.length) this.enterRoundIntro(this.roundIndex + 1);
        else this.enterFinale();
        break;
      default: return { ok: false };
    }
    return { ok: true };
  }

  enterRoundIntro(i) {
    this.roundIndex = i;
    this.round = null;
    this.phase = 'roundIntro';
    this.sfx('whoosh');
    this.changed();
  }

  startRound() {
    const def = this.plan[this.roundIndex];
    this.round = def.create(this);
    this.phase = 'round';
    this.sfx('go');
    this.round.start();
    this.changed();
  }

  /** Rounds call this when they are finished. */
  endRound() { this.finishRound(); }

  finishRound() {
    if (this.phase !== 'round' || !this.round) return;
    const def = this.plan[this.roundIndex];
    const res = this.round.result();
    if (this.round.dispose) this.round.dispose();
    this.draw({ op: 'clear' });
    this.results.push({
      id: def.id, title: def.title, icon: def.icon, skipped: !!res.skipped,
      spirit: res.skipped ? 0 : Math.max(0, Math.min(100, Math.round(res.spirit))),
      highlights: res.highlights || [],
    });
    this.round = null;
    this.phase = 'roundResult';
    this.sfx('roundEnd');
    this.changed();
  }

  enterFinale() {
    this.finale = this.buildFinale();
    this.phase = 'finale';
    this.sfx('win');
    this.changed();
  }

  tick() {
    if (this.paused || this.phase !== 'round' || !this.round) return;
    try {
      this.round.tick(this.now());
    } catch (err) {
      console.error('[round tick]', err);
    }
  }

  // ---------------------------------------------------------------- scoring

  spiritTotals() {
    const spirit = this.results.reduce((s, r) => s + r.spirit, 0);
    const skipped = this.results.filter((r) => r.skipped).length;
    const planned = this.plan.length || this.enabledRounds().length;
    return { spirit, spiritMax: (planned - skipped) * 100, earnedMax: (this.results.length - skipped) * 100 };
  }

  buildFinale() {
    const { spirit, earnedMax } = this.spiritTotals();
    const ratio = earnedMax ? spirit / earnedMax : 0;
    const tier = C.TIERS.find((t) => ratio >= t.min) || C.TIERS[C.TIERS.length - 1];
    const played = new Set(this.results.filter((r) => !r.skipped).map((r) => r.id));
    const players = [...this.players.values()].sort((a, b) => a.seq - b.seq);
    const awards = [];
    const wins = new Map();
    for (const aw of C.AWARDS) {
      if (!played.has(aw.round) || !players.length) continue;
      const best = Math.max(...players.map((p) => p.stats[aw.stat] || 0));
      if (best <= 0) continue;
      const top = shuffle(players.filter((p) => p.stats[aw.stat] === best)).sort((a, b) => (wins.get(a.id) || 0) - (wins.get(b.id) || 0));
      const winner = top[0];
      wins.set(winner.id, (wins.get(winner.id) || 0) + 1);
      awards.push({ pid: winner.id, emoji: aw.emoji, title: aw.title, desc: aw.desc });
    }
    const fun = shuffle(C.FUN_TITLES);
    let k = 0;
    for (const p of players) {
      if (wins.has(p.id)) continue;
      const f = fun[k++ % fun.length];
      awards.push({ pid: p.id, emoji: f.emoji, title: f.title, desc: f.desc });
    }
    return {
      spirit, max: earnedMax, percent: Math.round(ratio * 100), tier,
      breakdown: this.results.map((r) => ({ title: r.title, icon: r.icon, spirit: r.spirit, skipped: r.skipped })),
      awards,
    };
  }

  // ---------------------------------------------------------------- views

  controls() {
    const list = [];
    const add = (label, action, kind = 'primary', extra = {}) => list.push({ label, action, kind, ...extra });
    if (this.paused) {
      add('Resume', { type: 'pause', value: false });
      return list;
    }
    switch (this.phase) {
      case 'lobby':
        add('Start the game', { type: 'start' }, 'primary', { disabled: !this.players.size || !this.enabledRounds().length });
        break;
      case 'intro':
        add('Begin the mission', { type: 'next' });
        break;
      case 'roundIntro':
        add('Start challenge', { type: 'next' });
        break;
      case 'round':
        for (const c of this.round && this.round.hostControls ? this.round.hostControls() : []) {
          add(c.label, { type: 'round', action: c.action }, c.kind || 'primary');
        }
        add('End challenge', { type: 'endRound' }, 'danger', { confirm: 'End this challenge now and score it?' });
        break;
      case 'roundResult':
        add(this.roundIndex + 1 < this.plan.length ? 'Next challenge' : 'Launch the sleigh!', { type: 'next' });
        break;
      case 'finale':
        add('Play again', { type: 'restart' }, 'secondary', { confirm: 'Start a new game with the same team?' });
        break;
      default:
    }
    if (this.phase !== 'lobby' && this.phase !== 'finale') add('Pause', { type: 'pause', value: true }, 'secondary');
    return list;
  }

  baseView() {
    const { spirit, spiritMax } = this.spiritTotals();
    const inRound = ['roundIntro', 'round', 'roundResult'].includes(this.phase);
    const def = inRound ? this.plan[this.roundIndex] : null;
    return {
      phase: this.phase, paused: this.paused, spirit, spiritMax,
      roundIndex: this.roundIndex, roundCount: this.plan.length || this.enabledRounds().length,
      current: def ? { id: def.id, title: def.title, kind: def.kind, icon: def.icon, minutes: def.minutes } : null,
      lastResult: this.phase === 'roundResult' ? this.results[this.results.length - 1] : null,
    };
  }

  hostView() {
    const v = this.baseView();
    v.players = this.roster();
    v.rounds = ROUNDS.map((r) => ({ id: r.id, title: r.title, kind: r.kind, icon: r.icon, minutes: r.minutes, blurb: r.blurb, enabled: this.enabled[r.id] }));
    v.plan = this.plan.map((r) => r.id);
    v.results = this.results;
    v.controls = this.controls();
    if (v.current) v.current.howTo = this.plan[this.roundIndex].howTo;
    if (this.phase === 'round' && this.round) v.round = this.round.hostView();
    if (this.phase === 'finale' && this.finale) {
      v.finale = { ...this.finale, awards: this.finale.awards.map((a) => ({ ...a, player: this.publicPlayer(this.player(a.pid)) })) };
    }
    return v;
  }

  playerView(pid) {
    const p = this.players.get(pid);
    if (!p) return { unknown: true };
    const v = this.baseView();
    v.me = {
      id: p.id, name: p.name, avatar: p.avatar, head: p.id === this.headElf,
      profile: { done: p.profile.done, prompts: p.profile.prompts.map((id) => ({ id, text: promptText(id) })), answers: p.profile.answers },
    };
    v.team = this.roster().map(({ id, name, avatar, online, head }) => ({ id, name, avatar, online, head }));
    if (v.current) v.current.howTo = this.plan[this.roundIndex].playerHowTo;
    if (v.me.head) v.controls = this.controls();
    if (this.phase === 'round' && this.round) v.round = this.round.playerView(pid);
    if (this.phase === 'finale' && this.finale) {
      const { spirit, max, percent, tier, breakdown } = this.finale;
      v.finale = { spirit, max, percent, tier, breakdown, mine: this.finale.awards.filter((a) => a.pid === pid) };
    }
    return v;
  }

  /** Full drawing for screens that connect mid-turn. */
  drawSync() {
    return this.phase === 'round' && this.round && this.round.drawSync ? this.round.drawSync() : [];
  }
}

module.exports = { Game, ROUNDS, MAX_PLAYERS };
