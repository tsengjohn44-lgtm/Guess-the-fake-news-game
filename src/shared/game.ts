// Game rules and helpers shared by client, server and scripts. Owned by central.
import type { Character, FakeType, Message, PlayState, Puzzle } from './types';

export const GAME_NAME = 'Spot the Fake';
export const MAX_GUESSES = 3;

/** Points for finding the fake on guess 1, 2 or 3. Null (not found) or anything else scores 0. */
export const pointsFor = (foundOnGuess: number | null): number => {
  if (foundOnGuess === 1) return 3;
  if (foundOnGuess === 2) return 2;
  if (foundOnGuess === 3) return 1;
  return 0;
};

/** "YYYY-MM-DD" for the UTC day of `at`. Puzzle dates and Redis keys use this. */
export const utcDate = (at: Date = new Date()): string =>
  at.toISOString().slice(0, 10);

/**
 * Spoiler-free share text, or null while the round is still going.
 *
 *   Spot the Fake #12 🕵️
 *   ❌✅  found it on guess 2
 *   🔥 streak: 4
 */
export const buildShareText = (
  puzzleNumber: number,
  play: Pick<PlayState, 'status' | 'guesses'>,
  streak: number
): string | null => {
  let marks: string;
  let result: string;
  if (play.status === 'found') {
    const n = play.guesses.length;
    marks = '❌'.repeat(Math.max(n - 1, 0)) + '✅';
    result = `found it on guess ${n}`;
  } else if (play.status === 'missed') {
    marks = '❌'.repeat(MAX_GUESSES);
    result = "didn't find it";
  } else {
    return null;
  }
  return `${GAME_NAME} #${puzzleNumber} 🕵️\n${marks}  ${result}\n🔥 streak: ${streak}`;
};

/* ---------- Shape guards (types only; content rules live in scripts/validate-puzzles.ts) ---------- */

const FAKE_TYPES: readonly FakeType[] = [
  'contradiction',
  'timeline',
  'voice',
  'knowledge',
];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isString = (v: unknown): v is string => typeof v === 'string';

export const isFakeType = (v: unknown): v is FakeType =>
  typeof v === 'string' && FAKE_TYPES.some((t) => t === v);

export const isCharacter = (v: unknown): v is Character =>
  isRecord(v) &&
  isString(v.id) &&
  isString(v.name) &&
  isString(v.avatar) &&
  isString(v.bio) &&
  isString(v.style);

export const isMessage = (v: unknown): v is Message =>
  isRecord(v) &&
  isString(v.id) &&
  isString(v.from) &&
  isString(v.time) &&
  isString(v.text) &&
  (v.leftChat === undefined || typeof v.leftChat === 'boolean');

/** True when `v` has every Puzzle field with the right type. Use it to narrow parsed JSON without a cast. */
export const isPuzzle = (v: unknown): v is Puzzle =>
  isRecord(v) &&
  isString(v.date) &&
  typeof v.number === 'number' &&
  isString(v.title) &&
  Array.isArray(v.cast) &&
  v.cast.every(isCharacter) &&
  Array.isArray(v.messages) &&
  v.messages.every(isMessage) &&
  isString(v.fakeId) &&
  isFakeType(v.fakeType) &&
  Array.isArray(v.hints) &&
  v.hints.length === 2 &&
  v.hints.every(isString) &&
  isString(v.explanation);
