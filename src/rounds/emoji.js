'use strict';

const { EMOJI } = require('../content');
const { shuffle, matchAnswer, cleanText } = require('../util');

const PUZZLES = 14;
const PUZZLE_MS = 45000;
const HINT1_MS = 15000;
const HINT2_MS = 30000;
const SHOW_MS = 4500;
const POINTS = [10, 7, 4];

/** Letter blanks for the answer; level 1 reveals first letters, level 2 every third letter too. */
function hintWords(answer, level) {
  return answer.split(' ').map((word) => {
    let n = 0;
    return Array.from(word).map((ch) => {
      if (!/[a-z0-9]/i.test(ch)) return ch;
      const show = (level >= 1 && n === 0) || (level >= 2 && n % 3 === 0);
      n++;
      return show ? ch.toUpperCase() : '_';
    }).join('');
  });
}

class Emoji {
  constructor(game) {
    this.game = game;
    this.puzzles = shuffle(EMOJI).slice(0, PUZZLES);
    this.index = -1;
    this.points = 0;
    this.solved = 0;
    this.played = 0;
  }

  start() { this.show(0); }

  show(i) {
    this.index = i;
    this.stage = 'puzzle';
    this.startedAt = this.game.now();
    this.duration = PUZZLE_MS;
    this.deadline = this.startedAt + PUZZLE_MS;
    this.guesses = [];
    this.solver = null;
    this.hint = 0;
    this.game.changed();
  }

  hintLevel(now) {
    const t = now - this.startedAt;
    return t >= HINT2_MS ? 2 : t >= HINT1_MS ? 1 : 0;
  }

  finish(solverPid) {
    const now = this.game.now();
    this.played++;
    this.stage = solverPid ? 'solved' : 'missed';
    this.solver = solverPid;
    this.earned = 0;
    if (solverPid) {
      this.earned = POINTS[this.hintLevel(now)];
      this.points += this.earned;
      this.solved++;
      const p = this.game.player(solverPid);
      if (p) p.stats.emoji++;
      this.game.sfx('correct');
    } else {
      this.game.sfx('wrong');
    }
    this.duration = SHOW_MS;
    this.deadline = now + SHOW_MS;
    this.game.changed();
  }

  next() {
    if (this.index + 1 < this.puzzles.length) this.show(this.index + 1);
    else this.game.endRound();
  }

  tick(now) {
    if (this.stage === 'puzzle') {
      const level = this.hintLevel(now);
      if (level !== this.hint) {
        this.hint = level;
        this.game.sfx('hint');
        this.game.changed();
      }
      if (now >= this.deadline) this.finish(null);
    } else if (now >= this.deadline) {
      this.next();
    }
  }

  playerAction(pid, a) {
    if (a.type !== 'guess') return { ok: false };
    if (this.stage !== 'puzzle') return { ok: false, result: 'late' };
    const text = cleanText(a.text, 60);
    if (!text) return { ok: false };
    const verdict = matchAnswer(text, this.puzzles[this.index].accept);
    if (verdict === 'correct') {
      this.finish(pid);
      return { ok: true, result: 'correct' };
    }
    this.guesses.push({ pid, text: text.slice(0, 36), close: verdict === 'close' });
    if (this.guesses.length > 8) this.guesses.shift();
    this.game.changed();
    return { ok: true, result: verdict };
  }

  hostAction(a) {
    if (a.type !== 'next') return;
    if (this.stage === 'puzzle') this.finish(null);
    else this.next();
  }

  hostControls() {
    if (this.stage === 'puzzle') return [{ label: 'Reveal answer', action: { type: 'next' } }];
    return [{ label: this.index + 1 < this.puzzles.length ? 'Next puzzle' : 'Finish challenge', action: { type: 'next' } }];
  }

  view() {
    const p = this.puzzles[this.index];
    const v = {
      stage: this.stage, num: this.index + 1, of: this.puzzles.length, emoji: p.emoji, cat: p.cat,
      deadline: this.deadline, duration: this.duration, hintLevel: this.hint,
      hint: hintWords(p.answer, this.stage === 'puzzle' ? this.hint : 0),
      solved: this.solved,
    };
    if (this.stage !== 'puzzle') {
      v.answer = p.answer;
      v.earned = this.earned;
      v.solver = this.game.publicPlayer(this.game.player(this.solver));
    }
    return v;
  }

  hostView() {
    const v = this.view();
    v.guesses = this.guesses.map((g) => {
      const p = this.game.player(g.pid);
      return { name: p ? p.name : '?', avatar: p ? p.avatar : '❔', text: g.text, close: g.close };
    });
    return v;
  }

  playerView() { return this.view(); }

  result() {
    const max = POINTS[0] * Math.max(1, this.played);
    const spirit = this.played ? Math.round((100 * this.points) / max) : 0;
    return { spirit, highlights: [`${this.solved} of ${this.played} puzzles cracked`, `${this.points} puzzle points (the quicker, the more)`] };
  }
}

module.exports = {
  id: 'emoji',
  title: 'Emoji Express',
  kind: 'Emoji puzzles',
  icon: '🔍',
  minutes: 7,
  blurb: 'Decode Christmas movies, songs and things from emoji.',
  howTo: [
    'Emoji appear on the big screen. They spell out a Christmas movie, song or thing.',
    'Anyone can type a guess on their phone. Small typos are fine!',
    'The quicker you crack it, the more spirit. Hints appear after 15 and 30 seconds.',
  ],
  playerHowTo: [
    'Look at the big screen and type your guess. Guess as often as you like.',
    'Faster answers earn more spirit. Watch for the letter hints!',
  ],
  create: (game) => new Emoji(game),
  hintWords,
};
