'use strict';

const { PROFILE_PROMPTS } = require('../content');
const { shuffle, pick } = require('../util');

const VOTE_MS = 25000;
const REVEAL_MS = 9000;
const EARLY_MS = 2500;
const SKIP_MS = 6000;
const MAX_ITEMS = 12;

const promptText = (id) => (PROFILE_PROMPTS.find((p) => p.id === id) || { text: '' }).text;

class Wishes {
  constructor(game) {
    this.game = game;
    this.right = 0;
    this.total = 0;
    this.asked = 0;
  }

  start() {
    const withAnswers = [...this.game.players.values()].filter((p) => Object.keys(p.profile.answers).length);
    if (withAnswers.length < 3) {
      this.stage = 'skipped';
      this.duration = SKIP_MS;
      this.deadline = this.game.now() + SKIP_MS;
      this.game.changed();
      return;
    }
    this.suspects = withAnswers.sort((a, b) => a.seq - b.seq).map((p) => p.id);
    this.items = shuffle(withAnswers).slice(0, MAX_ITEMS).map((p) => {
      const id = pick(Object.keys(p.profile.answers));
      return { author: p.id, prompt: promptText(id), answer: p.profile.answers[id] };
    });
    this.ask(0);
  }

  ask(i) {
    this.index = i;
    this.stage = 'vote';
    this.votes = new Map();
    this.duration = VOTE_MS;
    this.deadline = this.game.now() + VOTE_MS;
    this.game.changed();
  }

  item() { return this.items[this.index]; }

  eligible() {
    const author = this.item().author;
    return this.game.connectedPlayers().filter((p) => p.id !== author);
  }

  reveal() {
    const { author } = this.item();
    const counted = new Set([...this.votes.keys(), ...this.eligible().map((p) => p.id)]);
    let right = 0;
    for (const [pid, target] of this.votes) {
      if (target !== author) continue;
      right++;
      const p = this.game.player(pid);
      if (p) p.stats.wishes++;
    }
    this.right += right;
    this.total += counted.size;
    this.asked++;
    this.last = { right, total: counted.size };
    this.stage = 'reveal';
    this.duration = REVEAL_MS;
    this.deadline = this.game.now() + REVEAL_MS;
    this.game.sfx(right * 2 >= counted.size && right > 0 ? 'correct' : 'wrong');
    this.game.changed();
  }

  next() {
    if (this.index + 1 < this.items.length) this.ask(this.index + 1);
    else this.game.endRound();
  }

  tick(now) {
    if (now < this.deadline) return;
    if (this.stage === 'skipped') this.game.endRound();
    else if (this.stage === 'vote') this.reveal();
    else this.next();
  }

  playerAction(pid, a) {
    if (a.type !== 'vote' || this.stage !== 'vote') return { ok: false };
    if (pid === this.item().author || a.target === pid || !this.suspects.includes(a.target)) return { ok: false };
    this.votes.set(pid, a.target);
    if (this.eligible().every((p) => this.votes.has(p.id))) this.deadline = Math.min(this.deadline, this.game.now() + EARLY_MS);
    this.game.changed();
    return { ok: true };
  }

  hostAction(a) {
    if (a.type !== 'next') return;
    if (this.stage === 'skipped') this.game.endRound();
    else if (this.stage === 'vote') this.reveal();
    else this.next();
  }

  hostControls() {
    if (this.stage === 'vote') return [{ label: 'Reveal', action: { type: 'next' } }];
    if (this.stage === 'reveal') return [{ label: this.index + 1 < this.items.length ? 'Next wish' : 'Finish challenge', action: { type: 'next' } }];
    return [{ label: 'Continue', action: { type: 'next' } }];
  }

  people(ids) {
    return ids.map((id) => this.game.publicPlayer(this.game.player(id))).filter(Boolean);
  }

  hostView() {
    if (this.stage === 'skipped') return { stage: 'skipped', deadline: this.deadline, duration: this.duration };
    const it = this.item();
    const v = {
      stage: this.stage, num: this.index + 1, of: this.items.length, prompt: it.prompt, answer: it.answer,
      deadline: this.deadline, duration: this.duration, voted: this.votes.size, eligible: this.eligible().length,
      suspects: this.people(this.suspects),
    };
    if (this.stage === 'reveal') {
      v.author = this.game.publicPlayer(this.game.player(it.author));
      v.right = this.last.right;
      v.total = this.last.total;
      v.tally = this.suspects
        .map((id) => ({ id, voters: this.people([...this.votes].filter(([, t]) => t === id).map(([pid]) => pid)) }))
        .filter((t) => t.voters.length || t.id === it.author)
        .map((t) => ({ ...this.game.publicPlayer(this.game.player(t.id)), voters: t.voters, isAuthor: t.id === it.author }));
    }
    return v;
  }

  playerView(pid) {
    if (this.stage === 'skipped') return { stage: 'skipped', deadline: this.deadline, duration: this.duration };
    const it = this.item();
    const v = {
      stage: this.stage, num: this.index + 1, of: this.items.length, prompt: it.prompt, answer: it.answer,
      deadline: this.deadline, duration: this.duration, isAuthor: pid === it.author,
      options: this.people(this.suspects.filter((id) => id !== pid)),
      mine: this.votes.get(pid) || null,
    };
    if (this.stage === 'reveal') {
      v.author = this.game.publicPlayer(this.game.player(it.author));
      v.right = this.last.right;
      v.total = this.last.total;
    }
    return v;
  }

  result() {
    if (this.stage === 'skipped') return { skipped: true, spirit: 0, highlights: ['Skipped: fewer than 3 elves filled in their North Pole Profile.'] };
    const spirit = this.total ? Math.round((100 * this.right) / this.total) : 0;
    return { spirit, highlights: [`${spirit}% of guesses were spot on`, `${this.asked} secret wish${this.asked === 1 ? '' : 'es'} revealed`] };
  }
}

module.exports = {
  id: 'wishes',
  title: 'Who Wished For That?',
  kind: 'Know your team',
  icon: '🔮',
  minutes: 6,
  blurb: 'Guess which teammate wrote each North Pole Profile answer.',
  howTo: [
    'Remember the North Pole Profile you filled in when you joined? Here come your answers!',
    'Everyone votes on their phone: WHO wrote it? The author keeps a straight face. 🤫',
    'After each reveal, the author gets 10 seconds of story time. 🎤',
  ],
  playerHowTo: [
    'Read the answer on the big screen and vote for who wrote it.',
    'If it’s yours, keep a poker face! 🤫',
  ],
  create: (game) => new Wishes(game),
};
