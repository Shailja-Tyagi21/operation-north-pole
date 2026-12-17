'use strict';

const { REINDEER } = require('../content');
const { shuffle, pick } = require('../util');
const { generateLineup, N } = require('../lineup-puzzle');

const SOLVE_MS = 7 * 60000;
const EXTEND_MS = 60000;
const LOCK_MS = 2500;
const SOLVED_MS = 8000;
const FAILED_MS = 10000;

class Lineup {
  constructor(game) {
    this.game = game;
    this.names = REINDEER.map((r) => r.name);
    this.attempts = [];
    this.moves = 0;
    this.lockUntil = 0;
    this.feedback = null;
  }

  start() {
    const players = shuffle(this.game.connectedPlayers());
    this.puzzle = generateLineup(this.names, Math.max(1, players.length));
    this.solution = this.puzzle.order;
    do {
      this.order = shuffle(this.solution);
    } while (this.correctCount(this.order) > 2);
    this.cards = new Map();
    this.puzzle.clues.forEach((_, i) => {
      if (!players.length) return;
      const p = players[i % players.length];
      if (!this.cards.has(p.id)) this.cards.set(p.id, []);
      this.cards.get(p.id).push(i);
    });
    this.stage = 'solving';
    this.duration = SOLVE_MS;
    this.deadline = this.game.now() + SOLVE_MS;
    this.game.changed();
  }

  correctCount(order) {
    return order.reduce((n, r, i) => n + (r === this.solution[i] ? 1 : 0), 0);
  }

  /** Clues held only by disconnected elves are handed to someone who is still here. */
  rebalance() {
    const online = this.game.connectedPlayers();
    if (!online.length) return;
    const onlineIds = new Set(online.map((p) => p.id));
    const held = new Set();
    for (const [pid, list] of this.cards) if (onlineIds.has(pid)) list.forEach((i) => held.add(i));
    let changed = false;
    this.puzzle.clues.forEach((_, i) => {
      if (held.has(i)) return;
      const p = online.slice().sort((a, b) => (this.cards.get(a.id) || []).length - (this.cards.get(b.id) || []).length)[0];
      if (!this.cards.has(p.id)) this.cards.set(p.id, []);
      this.cards.get(p.id).push(i);
      held.add(i);
      changed = true;
    });
    for (const p of online) {
      if (!(this.cards.get(p.id) || []).length) {
        this.cards.set(p.id, [Math.floor(Math.random() * this.puzzle.clues.length)]);
        changed = true;
      }
    }
    if (changed) this.game.changed();
  }

  tick(now) {
    if (this.stage === 'solving') {
      this.rebalance();
      if (now >= this.deadline) {
        this.stage = 'failed';
        this.order = this.solution.slice();
        this.duration = FAILED_MS;
        this.deadline = now + FAILED_MS;
        this.game.sfx('wrong');
        this.game.changed();
      }
    } else if (now >= this.deadline) {
      this.game.endRound();
    }
  }

  playerAction(pid, a) {
    if (this.stage !== 'solving') return { ok: false };
    const now = this.game.now();
    if (a.type === 'swap') {
      const x = Number(a.a);
      const y = Number(a.b);
      if (!Number.isInteger(x) || !Number.isInteger(y) || x === y || x < 0 || y < 0 || x >= N || y >= N) return { ok: false };
      [this.order[x], this.order[y]] = [this.order[y], this.order[x]];
      this.moves++;
      this.lastMove = pid;
      const p = this.game.player(pid);
      if (p) p.stats.lineup++;
      this.game.changed();
      return { ok: true };
    }
    if (a.type === 'submit') {
      if (now < this.lockUntil) return { ok: false, error: 'Hold your reindeer! Checking…' };
      const correct = this.correctCount(this.order);
      this.attempts.push({ correct, by: pid });
      this.lockUntil = now + LOCK_MS;
      if (correct === N) {
        this.stage = 'solved';
        this.duration = SOLVED_MS;
        this.deadline = now + SOLVED_MS;
        this.game.sfx('win');
      } else {
        this.feedback = { correct, at: now };
        this.game.sfx('wrong');
      }
      this.game.changed();
      return { ok: true, correct };
    }
    return { ok: false };
  }

  hostAction(a) {
    if (a.type === 'extend' && this.stage === 'solving') {
      this.deadline += EXTEND_MS;
      this.duration += EXTEND_MS;
    }
    if (a.type === 'next' && this.stage !== 'solving') this.game.endRound();
  }

  hostControls() {
    if (this.stage === 'solving') return [{ label: '+1 minute', action: { type: 'extend' }, kind: 'secondary' }];
    return [{ label: 'Continue', action: { type: 'next' } }];
  }

  view() {
    const last = this.attempts[this.attempts.length - 1];
    const by = this.lastMove ? this.game.player(this.lastMove) : null;
    return {
      stage: this.stage, deadline: this.deadline, duration: this.duration,
      reindeer: REINDEER, order: this.order.slice(),
      attempts: this.attempts.map((t) => t.correct),
      lastCorrect: last ? last.correct : null,
      lockUntil: this.lockUntil,
      lastMove: by ? { name: by.name, avatar: by.avatar } : null,
      clueCount: this.puzzle.clues.length,
    };
  }

  hostView() { return this.view(); }

  playerView(pid) {
    const v = this.view();
    v.clues = (this.cards.get(pid) || []).map((i) => this.puzzle.clues[i].text);
    return v;
  }

  result() {
    const tries = this.attempts.length;
    if (this.stage === 'solved') {
      return { spirit: Math.max(20, 100 - 15 * (tries - 1)), highlights: [`Solved on attempt #${tries}!`, `${this.moves} reindeer shuffles`] };
    }
    const best = Math.max(0, ...this.attempts.map((t) => t.correct));
    return { spirit: Math.min(40, best * 5), highlights: [`Not quite solved. The best attempt had ${best}/9 in place`, 'Santa harnessed them himself (grumbling)'] };
  }
}

module.exports = {
  id: 'lineup',
  title: 'The Reindeer Lineup',
  kind: 'Team logic puzzle',
  icon: '🦌',
  minutes: 8,
  blurb: 'Combine everyone’s secret clues to harness the reindeer in order.',
  howTo: [
    'The reindeer must be harnessed in exactly the right order, or the sleigh won’t fly!',
    'Each elf has secret clue cards on their phone. Read them aloud and work it out together.',
    'Anyone can swap reindeer on their phone. Submit when you’re sure: fewer attempts = more spirit.',
  ],
  playerHowTo: [
    'Read your clue(s) OUT LOUD to the team. Position 1 is the FRONT.',
    'Tap two reindeer to swap them. Submit when the whole team agrees!',
  ],
  create: (game) => new Lineup(game),
};
