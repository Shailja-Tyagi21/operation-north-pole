'use strict';

/*
 * Generates "Reindeer Lineup" logic puzzles: 9 reindeer in a single line (position 1 = front),
 * plus a set of clues that together have exactly one solution. Uniqueness is checked by brute
 * force over all 9! = 362,880 orders, which takes a few milliseconds per check.
 */

const { shuffle, pick } = require('./util');

const N = 9;
const TOTAL = 362880;

let PERMS = null;

/** Every permutation, flattened: PERMS[i * N + r] = position (0-based) of reindeer r in permutation i. */
function permutations() {
  if (PERMS) return PERMS;
  const out = new Uint8Array(TOTAL * N);
  const a = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const c = new Array(N).fill(0);
  out.set(a, 0);
  let k = 1;
  let i = 0;
  while (i < N) {
    if (c[i] < i) {
      const j = i % 2 === 0 ? 0 : c[i];
      const t = a[j];
      a[j] = a[i];
      a[i] = t;
      out.set(a, k * N);
      k++;
      c[i]++;
      i = 0;
    } else {
      c[i] = 0;
      i++;
    }
  }
  PERMS = out;
  return out;
}

const TESTS = {
  pos: (P, o, c) => P[o + c.a] === c.n,
  ahead1: (P, o, c) => P[o + c.b] === P[o + c.a] + 1,
  ahead: (P, o, c) => P[o + c.a] < P[o + c.b],
  adj: (P, o, c) => Math.abs(P[o + c.a] - P[o + c.b]) === 1,
  apart: (P, o, c) => Math.abs(P[o + c.a] - P[o + c.b]) !== 1,
  parity: (P, o, c) => (P[o + c.a] & 1) === c.p,
  half: (P, o, c) => (c.half === 'front' ? P[o + c.a] <= 3 : P[o + c.a] >= 5),
  gap: (P, o, c) => Math.abs(P[o + c.a] - P[o + c.b]) === c.k + 1,
  end: (P, o, c) => P[o + c.a] === 0 || P[o + c.a] === N - 1,
  between: (P, o, c) => {
    const x = P[o + c.a];
    const y = P[o + c.b];
    const z = P[o + c.c];
    return (x < y && y < z) || (z < y && y < x);
  },
};

// Weights make the puzzles varied without leaning on blunt "X is in position N" clues.
const WEIGHT = { pos: 0.35, ahead1: 1.4, ahead: 1, adj: 1.2, apart: 0.5, parity: 0.7, half: 0.8, gap: 1.1, end: 0.6, between: 0.9 };
const CAP = { pos: 1, parity: 2, half: 2, end: 1, apart: 2 };
// Most restrictive first, so brute-force checks can bail out early.
const CHECK_ORDER = { pos: 0, ahead1: 1, end: 2, adj: 3, gap: 4, between: 5, half: 6, parity: 7, ahead: 8, apart: 9 };

function candidates(pos) {
  const list = [];
  for (let a = 0; a < N; a++) {
    list.push({ type: 'pos', a, n: pos[a] });
    list.push({ type: 'parity', a, p: pos[a] & 1 });
    if (pos[a] <= 3) list.push({ type: 'half', a, half: 'front' });
    if (pos[a] >= 5) list.push({ type: 'half', a, half: 'back' });
    if (pos[a] === 0 || pos[a] === N - 1) list.push({ type: 'end', a });
  }
  for (let a = 0; a < N; a++) {
    for (let b = 0; b < N; b++) {
      if (a === b) continue;
      const d = pos[b] - pos[a];
      if (d === 1) list.push({ type: 'ahead1', a, b });
      if (d > 0) list.push({ type: 'ahead', a, b });
      if (a < b) {
        if (Math.abs(d) === 1) list.push({ type: 'adj', a, b });
        else {
          list.push({ type: 'apart', a, b });
          list.push({ type: 'gap', a, b, k: Math.abs(d) - 1 });
        }
      }
    }
  }
  for (let a = 0; a < N; a++) {
    for (let b = 0; b < N; b++) {
      for (let c = a + 1; c < N; c++) {
        if (b === a || b === c) continue;
        if ((pos[a] < pos[b] && pos[b] < pos[c]) || (pos[c] < pos[b] && pos[b] < pos[a])) list.push({ type: 'between', a, b, c });
      }
    }
  }
  return list;
}

function weightedOrder(list) {
  return list
    .map((c) => ({ c, key: Math.random() ** (1 / WEIGHT[c.type]) }))
    .sort((x, y) => y.key - x.key)
    .map((x) => x.c);
}

function filterAlive(P, alive, clue) {
  const test = TESTS[clue.type];
  const out = [];
  if (!alive) {
    for (let i = 0; i < TOTAL; i++) if (test(P, i * N, clue)) out.push(i);
  } else {
    for (const i of alive) if (test(P, i * N, clue)) out.push(i);
  }
  return out;
}

/** Count orders consistent with all clues (stops early at `limit`). */
function countSolutions(clues, limit = Infinity) {
  const P = permutations();
  const list = clues.slice().sort((x, y) => CHECK_ORDER[x.type] - CHECK_ORDER[y.type]);
  const tests = list.map((c) => TESTS[c.type]);
  let count = 0;
  outer: for (let i = 0; i < TOTAL; i++) {
    const o = i * N;
    for (let j = 0; j < list.length; j++) if (!tests[j](P, o, list[j])) continue outer;
    if (++count >= limit) break;
  }
  return count;
}

/** Returns true if `order` (reindeer index per position) satisfies the clue. */
function satisfies(order, clue) {
  const pos = new Uint8Array(N);
  order.forEach((r, i) => { pos[r] = i; });
  return TESTS[clue.type](pos, 0, clue);
}

const GRUDGES = ['', '', ' (they argued about carrots)', ' (a long story involving tinsel)', " (still not over last year's sleigh race)"];

function clueText(c, names) {
  const A = names[c.a];
  const B = names[c.b];
  const C = names[c.c];
  switch (c.type) {
    case 'pos':
      if (c.n === 0) return `${A} leads the team from the very front (position 1).`;
      if (c.n === N - 1) return `${A} is at the very back (position 9), right in front of the sleigh.`;
      return `${A} is in position ${c.n + 1}.`;
    case 'ahead1': return `${A} is directly in front of ${B}.`;
    case 'ahead': return `${A} is somewhere ahead of ${B}.`;
    case 'adj': return `${A} and ${B} are right next to each other.`;
    case 'apart': return `${A} refuses to stand next to ${B}${c.flavor || ''}.`;
    case 'parity': return `${A} is in an ${c.p ? 'even' : 'odd'}-numbered position.`;
    case 'half': return c.half === 'front' ? `${A} is in the front four (positions 1–4).` : `${A} is in the back four (positions 6–9).`;
    case 'gap': return c.k === 1 ? `Exactly 1 reindeer stands between ${A} and ${B}.` : `Exactly ${c.k} reindeer stand between ${A} and ${B}.`;
    case 'end': return `${A} is at one end of the line (first or last).`;
    case 'between': return `${B} is somewhere between ${A} and ${C}.`;
    default: return '';
  }
}

function attempt() {
  const P = permutations();
  const order = shuffle([...Array(N).keys()]);
  const pos = new Array(N);
  order.forEach((r, i) => { pos[r] = i; });
  const pool = weightedOrder(candidates(pos));
  let alive = null;
  const chosen = [];
  const counts = {};
  for (const clue of pool) {
    if ((counts[clue.type] || 0) >= (CAP[clue.type] || Infinity)) continue;
    const next = filterAlive(P, alive, clue);
    if (next.length < (alive ? alive.length : TOTAL)) {
      chosen.push(clue);
      counts[clue.type] = (counts[clue.type] || 0) + 1;
      alive = next;
      if (alive.length === 1) break;
    }
  }
  if (!alive || alive.length !== 1) return null;
  let set = chosen.slice();
  for (const clue of shuffle(chosen)) {
    const rest = set.filter((x) => x !== clue);
    if (countSolutions(rest, 2) === 1) set = rest;
  }
  return { order, pos, clues: set, pool };
}

/**
 * @param {string[]} names reindeer names, indexed like the puzzle's reindeer ids
 * @param {number} want how many clue cards we would like (one per player); extra cards are
 *   true-but-redundant clues so everyone gets something to share.
 */
function generateLineup(names, want = 10) {
  let best = null;
  for (let t = 0; t < 6; t++) {
    const result = attempt();
    if (!result) continue;
    const size = result.clues.length;
    if (!best || Math.abs(size - 10) < Math.abs(best.clues.length - 10)) best = result;
    if (size >= 7 && size <= 12) break;
  }
  const clues = best.clues.slice();
  const used = new Set(clues.map((c) => JSON.stringify(c)));
  const extras = best.pool.filter((c) => ['ahead', 'apart', 'parity', 'half', 'between'].includes(c.type) && !used.has(JSON.stringify(c)));
  while (clues.length < want && extras.length) clues.push(extras.shift());
  for (const c of clues) if (c.type === 'apart') c.flavor = pick(GRUDGES);
  return {
    order: best.order,
    clues: shuffle(clues).map((c) => ({ ...c, text: clueText(c, names) })),
  };
}

module.exports = { generateLineup, countSolutions, satisfies, clueText, N };
