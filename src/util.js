'use strict';

const crypto = require('crypto');

function randomId(bytes = 9) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

/** Single-line, length-limited user text. */
function cleanText(value, max) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Lowercase, strip accents/punctuation and a leading article so guesses compare fairly. */
function normalizeAnswer(value) {
  return String(value == null ? '' : value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’‘`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(the|a|an) /, '');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Compare a typed guess with the accepted answers, forgiving small typos.
 * @returns {'correct'|'close'|'wrong'}
 */
function matchAnswer(guess, accepted) {
  const g = normalizeAnswer(guess).replace(/ /g, '');
  if (!g) return 'wrong';
  let close = false;
  for (const option of accepted) {
    const a = normalizeAnswer(option).replace(/ /g, '');
    if (g === a) return 'correct';
    const distance = levenshtein(g, a);
    if (distance <= Math.floor(a.length / 6)) return 'correct';
    if (distance <= Math.max(1, Math.floor(a.length / 3))) close = true;
  }
  return close ? 'close' : 'wrong';
}

function sortLetters(word) {
  return word.split('').sort().join('');
}

module.exports = { randomId, shuffle, pick, clamp, cleanText, normalizeAnswer, levenshtein, matchAnswer, sortLetters };
