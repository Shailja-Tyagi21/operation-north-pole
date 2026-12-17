'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Game } = require('../src/game');
const { countSolutions } = require('../src/lineup-puzzle');

function setup(n = 10, { profiles = true } = {}) {
  let t = 1_000_000;
  const game = new Game({ clock: () => t, tickMs: 0 });
  const ids = [];
  for (let i = 0; i < n; i++) {
    const { pid } = game.join({ name: `Elf ${i + 1}`, avatar: '🎅' });
    game.setConnected(pid, +1);
    if (profiles) {
      const p = game.player(pid);
      game.playerAction(pid, { type: 'profile', answers: Object.fromEntries(p.profile.prompts.map((id) => [id, `answer ${i} ${id}`])) });
    }
    ids.push(pid);
  }
  const advance = (ms) => {
    t += ms;
    game.tick();
  };
  return { game, ids, advance };
}

function enterNextRound(game, id) {
  assert.ok(['intro', 'roundResult'].includes(game.phase), `unexpected phase ${game.phase}`);
  game.hostAction({ type: 'next' });
  assert.equal(game.phase, 'roundIntro');
  assert.equal(game.plan[game.roundIndex].id, id);
  game.hostAction({ type: 'next' });
  assert.equal(game.phase, 'round');
}

function runUntil(advance, cond, step = 500, limit = 2000) {
  for (let i = 0; i < limit && !cond(); i++) advance(step);
  assert.ok(cond(), 'condition never became true');
}

test('a 10-player team can play every challenge through to the finale', () => {
  const { game, ids, advance } = setup(10);
  assert.equal(game.hostAction({ type: 'start' }).ok, true);
  assert.equal(game.phase, 'intro');

  // Trivia: everyone answers correctly.
  enterNextRound(game, 'trivia');
  while (game.phase === 'round') {
    const r = game.round;
    if (r.stage === 'question') {
      for (const pid of ids) game.playerAction(pid, { type: 'answer', choice: r.questions[r.index].correct });
      assert.ok(r.deadline <= game.now() + 2500, 'all answered → timer shortens');
    }
    advance(r.stage === 'question' ? 2500 : 8000);
  }
  assert.equal(game.results.at(-1).spirit, 100);

  // Emoji: someone guesses every puzzle instantly (with a typo).
  enterNextRound(game, 'emoji');
  while (game.phase === 'round') {
    const r = game.round;
    if (r.stage === 'puzzle') {
      const wrong = game.playerAction(ids[1], { type: 'guess', text: 'definitely not it' });
      assert.equal(wrong.result, 'wrong');
      const answer = r.puzzles[r.index].answer;
      const typo = answer.length > 8 ? answer.slice(0, -1) : answer;
      assert.equal(game.playerAction(ids[0], { type: 'guess', text: typo }).result, 'correct', `guess "${typo}"`);
    }
    advance(5000);
  }
  assert.equal(game.results.at(-1).spirit, 100);

  // Scramble: everyone solves 3 words; stale answers are rejected.
  enterNextRound(game, 'scramble');
  const scr = game.round;
  for (let k = 0; k < 3; k++) {
    for (const pid of ids) {
      const s = scr.byPlayer.get(pid);
      assert.notEqual(s.letters.join(''), s.word);
      assert.equal(game.playerAction(pid, { type: 'answer', seq: s.seq - 1, text: s.word }).result, 'stale');
      assert.equal(game.playerAction(pid, { type: 'answer', seq: s.seq, text: s.word }).result, 'correct');
    }
  }
  runUntil(advance, () => game.phase === 'roundResult', 10000);
  assert.equal(game.results.at(-1).spirit, 100);

  // Launch control: owners carry out every instruction they "hear".
  enterNextRound(game, 'panel');
  const panel = game.round;
  assert.equal(panel.stage, 'warmup');
  assert.equal(game.playerAction(ids[0], { type: 'press', id: panel.controls.find((c) => c.owner !== ids[0]).id }).ok, false, 'cannot touch other elves’ controls');
  advance(12000);
  assert.equal(panel.stage, 'play');
  while (game.phase === 'round') {
    for (const [, ins] of [...panel.instr]) {
      const c = panel.byId.get(ins.controlId);
      const action = c.type === 'button' ? { type: 'press', id: c.id } : { type: 'set', id: c.id, value: ins.target };
      assert.equal(game.playerAction(c.owner, action).ok, true);
    }
    advance(1000);
  }
  assert.ok(panel.done >= panel.goal, `done ${panel.done} / goal ${panel.goal}`);
  assert.equal(game.results.at(-1).spirit, 100);

  // Who wished: everybody votes for the right author; authors can't vote.
  enterNextRound(game, 'wishes');
  while (game.phase === 'round') {
    const r = game.round;
    if (r.stage === 'vote') {
      const { author } = r.item();
      assert.equal(game.playerAction(author, { type: 'vote', target: ids.find((x) => x !== author) }).ok, false);
      for (const pid of ids) if (pid !== author) game.playerAction(pid, { type: 'vote', target: author });
    }
    advance(r.stage === 'vote' ? 2500 : 9000);
  }
  assert.equal(game.results.at(-1).spirit, 100);

  // Reindeer games: each performer gets 2 right, then the host ends the turn.
  enterNextRound(game, 'perform');
  const perf = game.round;
  let drawn = 0;
  game.on('draw', (m) => { if (m.op === 'add') drawn++; });
  while (game.phase === 'round') {
    const t = perf.turn();
    if (perf.stage === 'ready') {
      assert.equal(game.playerAction(ids.find((x) => x !== t.pid), { type: 'go' }).ok, false, 'only the performer starts');
      game.playerAction(t.pid, { type: 'go' });
      assert.ok(game.playerView(t.pid).round.prompt, 'performer sees the prompt');
      assert.equal(game.playerView(ids.find((x) => x !== t.pid)).round.prompt, undefined, 'others do not');
      if (t.mode === 'draw') game.playerAction(t.pid, { type: 'draw', sid: 's1', color: '#d62839', w: 8, pts: [10, 10, 200, 300] });
      game.playerAction(t.pid, { type: 'got' });
      game.playerAction(t.pid, { type: 'got' });
      game.hostAction({ type: 'next' });
    }
    advance(4500);
  }
  assert.ok(drawn >= 1, 'drawing strokes are broadcast');
  assert.equal(game.results.at(-1).spirit, 100);

  // Reindeer lineup: clue cards are spread out; the team arranges the solution and submits once.
  enterNextRound(game, 'lineup');
  const lu = game.round;
  assert.equal(countSolutions(lu.puzzle.clues, 2), 1, 'puzzle has exactly one solution');
  for (const pid of ids) assert.ok(game.playerView(pid).round.clues.length >= 1, 'every elf holds a clue');
  const first = game.playerAction(ids[0], { type: 'submit' });
  assert.ok(first.correct < 9);
  advance(3000);
  for (let i = 0; i < 9; i++) {
    const j = lu.order.indexOf(lu.solution[i]);
    if (j !== i) game.playerAction(ids[i % ids.length], { type: 'swap', a: i, b: j });
  }
  assert.deepEqual(lu.order, lu.solution);
  assert.equal(game.playerAction(ids[0], { type: 'submit' }).correct, 9);
  assert.equal(lu.stage, 'solved');
  runUntil(advance, () => game.phase === 'roundResult');
  assert.equal(game.results.at(-1).spirit, 85, 'second attempt costs 15 spirit');

  // Finale
  game.hostAction({ type: 'next' });
  assert.equal(game.phase, 'finale');
  const fin = game.hostView().finale;
  assert.equal(fin.spirit, 685);
  assert.equal(fin.max, 700);
  assert.equal(fin.tier.title, 'Legendary Elves!');
  for (const pid of ids) assert.ok(game.playerView(pid).finale.mine.length >= 1, 'every elf gets an award');

  game.hostAction({ type: 'restart' });
  assert.equal(game.phase, 'lobby');
  assert.equal(game.players.size, 10, 'players are kept for a rematch');
  game.dispose();
});

test('pausing freezes every timer', () => {
  const { game, advance } = setup(3);
  game.hostAction({ type: 'start' });
  game.hostAction({ type: 'next' });
  game.hostAction({ type: 'next' });
  const r = game.round;
  const left = r.deadline - game.now();
  game.hostAction({ type: 'pause', value: true });
  advance(60000);
  assert.equal(r.deadline - game.now(), left);
  assert.equal(game.playerAction([...game.players.keys()][0], { type: 'answer', choice: 0 }).error, 'paused');
  game.hostAction({ type: 'next' });
  assert.equal(game.paused, false, 'Next while paused resumes');
  advance(left + 1);
  assert.equal(r.stage, 'reveal');
  game.dispose();
});

test('"Who Wished For That?" is skipped (and not scored) without enough profiles', () => {
  const { game, advance } = setup(4, { profiles: false });
  for (const r of game.hostView().rounds) if (r.id !== 'wishes') game.hostAction({ type: 'toggleRound', id: r.id });
  game.hostAction({ type: 'start' });
  game.hostAction({ type: 'next' });
  game.hostAction({ type: 'next' });
  assert.equal(game.round.stage, 'skipped');
  advance(7000);
  assert.equal(game.phase, 'roundResult');
  assert.equal(game.results[0].skipped, true);
  assert.equal(game.spiritTotals().spiritMax, 0);
  game.dispose();
});

test('the Head Elf can drive the game from their phone, other elves cannot', () => {
  const { game, ids } = setup(3);
  assert.equal(game.playerAction(ids[1], { type: 'host', action: { type: 'start' } }).ok, false);
  assert.equal(game.playerAction(ids[0], { type: 'host', action: { type: 'start' } }).ok, true);
  assert.equal(game.phase, 'intro');
  assert.ok(game.playerView(ids[0]).controls.length > 0);
  assert.equal(game.playerView(ids[1]).controls, undefined);
  game.removePlayer(ids[0]);
  assert.equal(game.headElf, ids[1], 'crown passes on when the Head Elf leaves');
  game.dispose();
});

test('late joiners get dropped into a running round', () => {
  const { game, advance } = setup(3);
  for (const r of game.hostView().rounds) if (r.id !== 'scramble') game.hostAction({ type: 'toggleRound', id: r.id });
  game.hostAction({ type: 'start' });
  game.hostAction({ type: 'next' });
  game.hostAction({ type: 'next' });
  const { pid } = game.join({ name: 'Latecomer' });
  game.setConnected(pid, 1);
  advance(200);
  assert.ok(game.playerView(pid).round.letters.length > 0);
  game.dispose();
});
