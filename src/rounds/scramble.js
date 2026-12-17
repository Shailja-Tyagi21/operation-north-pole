'use strict';

const { WORDS } = require('../content');
const { shuffle, sortLetters } = require('../util');

const ROUND_MS = 180000;
const PER_PLAYER_GOAL = 3;

function scramble(word) {
  const letters = word.split('');
  for (let t = 0; t < 40; t++) {
    const s = shuffle(letters);
    if (s.join('') !== word && s.slice(0, 2).join('') !== word.slice(0, 2)) return s;
  }
  return letters.slice().reverse();
}

class Scramble {
  constructor(game) {
    this.game = game;
    this.pool = shuffle(WORDS);
    this.poolIndex = 0;
    this.byPlayer = new Map();
    this.solved = 0;
    this.feed = [];
  }

  start() {
    const players = this.game.connectedPlayers();
    this.goal = Math.max(6, PER_PLAYER_GOAL * players.length);
    this.duration = ROUND_MS;
    this.deadline = this.game.now() + ROUND_MS;
    for (const p of players) this.assign(p.id);
    this.game.changed();
  }

  nextWord() {
    const held = new Set([...this.byPlayer.values()].map((s) => s.word));
    for (let tries = 0; tries < this.pool.length; tries++) {
      const w = this.pool[this.poolIndex++ % this.pool.length];
      if (!held.has(w)) return w;
    }
    return this.pool[this.poolIndex++ % this.pool.length];
  }

  assign(pid) {
    const prev = this.byPlayer.get(pid);
    const word = this.nextWord();
    this.byPlayer.set(pid, { word, letters: scramble(word), hint: 0, help: false, seq: prev ? prev.seq + 1 : 1, mine: prev ? prev.mine : 0 });
  }

  tick(now) {
    for (const p of this.game.connectedPlayers()) {
      if (!this.byPlayer.has(p.id)) {
        this.assign(p.id);
        this.game.changed();
      }
    }
    if (now >= this.deadline) this.game.endRound();
  }

  playerAction(pid, a) {
    let s = this.byPlayer.get(pid);
    if (!s) {
      this.assign(pid);
      s = this.byPlayer.get(pid);
    }
    switch (a.type) {
      case 'answer': {
        if (a.seq !== s.seq) return { ok: false, result: 'stale' };
        const guess = String(a.text || '').toUpperCase().replace(/[^A-Z]/g, '');
        if (guess === s.word) {
          this.solved++;
          s.mine++;
          const p = this.game.player(pid);
          if (p) p.stats.words++;
          this.feed.unshift({ pid, word: s.word });
          this.feed.length = Math.min(this.feed.length, 6);
          this.game.sfx(this.solved === this.goal ? 'fanfare' : 'ding');
          const word = s.word;
          this.assign(pid);
          this.game.changed();
          return { ok: true, result: 'correct', word };
        }
        if (guess.length === s.word.length && sortLetters(guess) === sortLetters(s.word)) return { ok: true, result: 'anagram' };
        return { ok: true, result: 'wrong' };
      }
      case 'hint':
        if (s.hint < Math.max(1, s.word.length - 3)) s.hint++;
        this.game.changed();
        return { ok: true };
      case 'help':
        s.help = !s.help;
        this.game.changed();
        return { ok: true };
      case 'skip':
        this.assign(pid);
        this.game.changed();
        return { ok: true };
      default:
        return { ok: false };
    }
  }

  hostAction() {}

  hostControls() { return []; }

  hostView() {
    const name = (pid) => this.game.publicPlayer(this.game.player(pid)) || { name: '?', avatar: '❔' };
    return {
      deadline: this.deadline, duration: this.duration, solved: this.solved, goal: this.goal,
      feed: this.feed.map((f) => ({ ...name(f.pid), word: f.word })),
      help: [...this.byPlayer.entries()]
        .filter(([pid, s]) => s.help && this.game.isConnected(pid))
        .map(([pid, s]) => ({ ...name(pid), letters: s.letters.join(''), hint: s.word.slice(0, s.hint) })),
    };
  }

  playerView(pid) {
    const s = this.byPlayer.get(pid);
    const v = { deadline: this.deadline, duration: this.duration, solved: this.solved, goal: this.goal };
    if (s) Object.assign(v, { seq: s.seq, letters: s.letters, hint: s.word.slice(0, s.hint), help: s.help, mine: s.mine });
    return v;
  }

  result() {
    const spirit = Math.min(100, Math.round((100 * this.solved) / this.goal));
    return { spirit, highlights: [`${this.solved} words untangled (goal: ${this.goal})`] };
  }
}

module.exports = {
  id: 'scramble',
  title: 'Untangle the Lights',
  kind: 'Word scramble',
  icon: '💡',
  minutes: 4,
  blurb: 'Everyone untangles their own scrambled Christmas words.',
  howTo: [
    'Everyone gets their own scrambled Christmas word. Tap the letters in the right order.',
    'Stuck? Tap 🆘 to put your word up here so the team can shout out the answer. 💡 reveals a letter.',
    'Reach the team goal before the 3 minutes are up!',
  ],
  playerHowTo: [
    'Tap the letters in order to untangle the word.',
    'Stuck? Use 💡 for a letter, 🆘 to ask the team, or ⏭ for a new word.',
  ],
  create: (game) => new Scramble(game),
};
