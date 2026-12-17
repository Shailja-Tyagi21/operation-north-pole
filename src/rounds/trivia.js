'use strict';

const { TRIVIA } = require('../content');
const { shuffle } = require('../util');

const QUESTIONS = 12;
const ANSWER_MS = 20000;
const REVEAL_MS = 8000;
const EARLY_MS = 2500;

class Trivia {
  constructor(game) {
    this.game = game;
    this.questions = shuffle(TRIVIA).slice(0, QUESTIONS).map((q) => {
      const order = shuffle(q.options.map((_, i) => i));
      return { q: q.q, options: order.map((i) => q.options[i]), correct: order.indexOf(0), fact: q.fact };
    });
    this.index = -1;
    this.right = 0;
    this.total = 0;
    this.asked = 0;
  }

  start() { this.ask(0); }

  ask(i) {
    this.index = i;
    this.stage = 'question';
    this.answers = new Map();
    this.duration = ANSWER_MS;
    this.deadline = this.game.now() + ANSWER_MS;
    this.game.changed();
  }

  reveal() {
    const q = this.questions[this.index];
    const counted = new Set([...this.answers.keys(), ...this.game.connectedPlayers().map((p) => p.id)]);
    const counts = q.options.map(() => 0);
    let right = 0;
    for (const [pid, choice] of this.answers) {
      counts[choice]++;
      if (choice === q.correct) {
        right++;
        const p = this.game.player(pid);
        if (p) p.stats.trivia++;
      }
    }
    this.right += right;
    this.total += counted.size;
    this.asked++;
    this.last = { right, total: counted.size, counts };
    this.stage = 'reveal';
    this.duration = REVEAL_MS;
    this.deadline = this.game.now() + REVEAL_MS;
    this.game.sfx(right * 2 >= counted.size && right > 0 ? 'correct' : 'wrong');
    this.game.changed();
  }

  next() {
    if (this.index + 1 < this.questions.length) this.ask(this.index + 1);
    else this.game.endRound();
  }

  tick(now) {
    if (now < this.deadline) return;
    if (this.stage === 'question') this.reveal();
    else this.next();
  }

  playerAction(pid, a) {
    if (a.type !== 'answer' || this.stage !== 'question') return { ok: false };
    const choice = Number(a.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice >= this.questions[this.index].options.length) return { ok: false };
    this.answers.set(pid, choice);
    if (this.game.connectedPlayers().every((p) => this.answers.has(p.id))) {
      this.deadline = Math.min(this.deadline, this.game.now() + EARLY_MS);
    }
    this.game.changed();
    return { ok: true };
  }

  hostAction(a) {
    if (a.type !== 'next') return;
    if (this.stage === 'question') this.reveal();
    else this.next();
  }

  hostControls() {
    if (this.stage === 'question') return [{ label: 'Reveal answer', action: { type: 'next' } }];
    return [{ label: this.index + 1 < this.questions.length ? 'Next question' : 'Finish challenge', action: { type: 'next' } }];
  }

  baseView() {
    const q = this.questions[this.index];
    return { stage: this.stage, num: this.index + 1, of: this.questions.length, q: q.q, options: q.options, deadline: this.deadline, duration: this.duration };
  }

  hostView() {
    const v = this.baseView();
    v.answered = [...this.answers.keys()];
    v.active = this.game.connectedPlayers().length;
    if (this.stage === 'reveal') {
      const q = this.questions[this.index];
      Object.assign(v, { correct: q.correct, counts: this.last.counts, right: this.last.right, total: this.last.total, fact: q.fact });
    }
    return v;
  }

  playerView(pid) {
    const v = this.baseView();
    v.mine = this.answers.has(pid) ? this.answers.get(pid) : null;
    if (this.stage === 'reveal') {
      v.correct = this.questions[this.index].correct;
      v.right = this.last.right;
      v.total = this.last.total;
    }
    return v;
  }

  result() {
    const spirit = this.total ? Math.round((100 * this.right) / this.total) : 0;
    return {
      spirit,
      highlights: [`Team accuracy: ${spirit}%`, `${this.right} correct answers over ${this.asked} question${this.asked === 1 ? '' : 's'}`],
    };
  }
}

module.exports = {
  id: 'trivia',
  title: 'Elf Academy',
  kind: 'Christmas trivia',
  icon: '🎓',
  minutes: 6,
  blurb: '12 festive questions. Every correct elf adds spirit.',
  howTo: [
    'A question appears here and on every phone.',
    'Everyone answers on their own phone. You can change your answer until time runs out.',
    'Talk it over: it’s teamwork! Every correct elf adds Christmas Spirit.',
  ],
  playerHowTo: [
    'Tap an answer on your phone. You can change it until the timer ends.',
    'Discuss with the team, because every correct answer counts!',
  ],
  create: (game) => new Trivia(game),
};
