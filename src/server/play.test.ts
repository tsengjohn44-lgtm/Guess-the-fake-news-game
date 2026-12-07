import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../shared/types';
import {
  addDays,
  checkGuess,
  decodeLbScore,
  encodeGuess,
  freshPlayState,
  lbScore,
  nextStreak,
  outcomeOf,
  parsePlayRecord,
  parseStatsCounts,
  parseStreakRecord,
  statsSummary,
  toPlayState,
  visibleStreak,
} from './play';
import type { GuessRecord, PlayRecord } from './play';

const puzzle: Puzzle = {
  date: '2026-12-05',
  number: 1,
  title: 'Test Chat',
  cast: [
    { id: 'a', name: 'A', avatar: '🦊', bio: 'b', style: 's' },
    { id: 'b', name: 'B', avatar: '🐢', bio: 'b', style: 's' },
    { id: 'c', name: 'C', avatar: '🐙', bio: 'b', style: 's' },
  ],
  messages: [
    { id: 'm1', from: 'a', time: '9:41 PM', text: 'one' },
    { id: 'm2', from: 'b', time: '9:42 PM', text: 'two' },
    { id: 'm3', from: 'c', time: '9:43 PM', text: 'three' },
    { id: 'm4', from: 'a', time: '9:44 PM', text: 'four' },
    { id: 'm5', from: 'b', time: '9:45 PM', text: 'five' },
    {
      id: 'm6',
      from: 'c',
      time: '9:46 PM',
      text: 'C left the chat',
      leftChat: true,
    },
  ],
  fakeId: 'm4',
  fakeType: 'timeline',
  hints: ['HINT_ONE', 'HINT_TWO'],
  explanation: 'EXPLANATION',
};

const START = 1_000_000;
const g = (id: string, offsetMs: number): GuessRecord => ({
  id,
  at: START + offsetMs,
});
const rec = (...guesses: GuessRecord[]): PlayRecord => ({
  startedAt: START,
  guesses,
});

describe('toPlayState', () => {
  it('starts fresh with no hints and no reveal', () => {
    expect(freshPlayState(puzzle)).toEqual({
      status: 'new',
      guesses: [],
      guessesLeft: 3,
      hints: [],
      score: null,
      solveMs: null,
      reveal: null,
    });
  });

  it('unlocks one hint per wrong guess and never reveals mid-round', () => {
    const one = toPlayState(puzzle, rec(g('m1', 10)));
    expect(one).toMatchObject({
      status: 'playing',
      guessesLeft: 2,
      hints: ['HINT_ONE'],
      score: null,
      solveMs: null,
      reveal: null,
    });
    const two = toPlayState(puzzle, rec(g('m1', 10), g('m2', 20)));
    expect(two).toMatchObject({
      status: 'playing',
      guessesLeft: 1,
      hints: ['HINT_ONE', 'HINT_TWO'],
      reveal: null,
    });
    for (const state of [one, two]) {
      const json = JSON.stringify(state);
      expect(json).not.toContain('EXPLANATION');
      expect(json).not.toContain('timeline');
    }
  });

  it('scores 3/2/1 by the guess that found it, with solveMs from startedAt', () => {
    expect(toPlayState(puzzle, rec(g('m4', 5000)))).toMatchObject({
      status: 'found',
      guesses: ['m4'],
      guessesLeft: 2,
      hints: [],
      score: 3,
      solveMs: 5000,
      reveal: {
        fakeId: 'm4',
        fakeType: 'timeline',
        explanation: 'EXPLANATION',
      },
    });
    expect(toPlayState(puzzle, rec(g('m1', 1), g('m4', 48210)))).toMatchObject({
      status: 'found',
      score: 2,
      solveMs: 48210,
      hints: ['HINT_ONE'],
    });
    expect(
      toPlayState(puzzle, rec(g('m1', 1), g('m2', 2), g('m4', 3)))
    ).toMatchObject({ status: 'found', score: 1, guessesLeft: 0 });
  });

  it('misses after 3 wrong guesses with score 0 and the reveal', () => {
    const state = toPlayState(
      puzzle,
      rec(g('m1', 1), g('m2', 2), g('m3', 3000))
    );
    expect(state).toMatchObject({
      status: 'missed',
      guessesLeft: 0,
      hints: ['HINT_ONE', 'HINT_TWO'],
      score: 0,
      solveMs: 3000,
    });
    expect(state.reveal?.fakeId).toBe('m4');
  });
});

describe('checkGuess', () => {
  it('rejects leftChat lines and unknown ids', () => {
    expect(checkGuess(puzzle, rec(), 'm6')).toEqual({
      ok: false,
      code: 'invalid_message',
    });
    expect(checkGuess(puzzle, rec(), 'nope')).toEqual({
      ok: false,
      code: 'invalid_message',
    });
  });

  it('rejects a repeat accusation and any guess after the round ends', () => {
    expect(checkGuess(puzzle, rec(g('m1', 1)), 'm1')).toEqual({
      ok: false,
      code: 'already_guessed',
    });
    expect(checkGuess(puzzle, rec(g('m4', 1)), 'm1')).toEqual({
      ok: false,
      code: 'round_over',
    });
    expect(
      checkGuess(puzzle, rec(g('m1', 1), g('m2', 2), g('m3', 3)), 'm5')
    ).toEqual({ ok: false, code: 'round_over' });
    expect(checkGuess(puzzle, rec(g('m1', 1)), 'm4')).toEqual({ ok: true });
  });
});

describe('parsePlayRecord', () => {
  it('round-trips encoded guesses and stops at the first gap', () => {
    const hash = {
      startedAt: String(START),
      g1: encodeGuess(g('m1', 10)),
      g2: encodeGuess(g('m4', 20)),
      g4: encodeGuess(g('m5', 30)),
    };
    expect(parsePlayRecord(hash)).toEqual(rec(g('m1', 10), g('m4', 20)));
    expect(parsePlayRecord({})).toEqual({ startedAt: null, guesses: [] });
  });
});

describe('outcomeOf', () => {
  it('buckets finished rounds', () => {
    expect(outcomeOf(toPlayState(puzzle, rec(g('m4', 1))))).toBe('guess1');
    expect(outcomeOf(toPlayState(puzzle, rec(g('m1', 1), g('m4', 2))))).toBe(
      'guess2'
    );
    expect(
      outcomeOf(toPlayState(puzzle, rec(g('m1', 1), g('m2', 2), g('m4', 3))))
    ).toBe('guess3');
    expect(
      outcomeOf(toPlayState(puzzle, rec(g('m1', 1), g('m2', 2), g('m3', 3))))
    ).toBe('missed');
  });
});

describe('streak', () => {
  it('adds 1 for consecutive dates, ignores older dates, resets on a gap', () => {
    const none = { count: 0, last: null };
    const s1 = nextStreak(none, '2026-12-05');
    expect(s1).toEqual({ count: 1, last: '2026-12-05' });
    const s2 = nextStreak(s1, '2026-12-06');
    expect(s2).toEqual({ count: 2, last: '2026-12-06' });
    expect(nextStreak(s2, '2026-12-04')).toBe(s2);
    expect(nextStreak(s2, '2026-12-06')).toBe(s2);
    expect(nextStreak(s2, '2026-12-09')).toEqual({
      count: 1,
      last: '2026-12-09',
    });
  });

  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('shows 0 once the last finished date is before yesterday', () => {
    const s = { count: 4, last: '2026-12-05' };
    expect(visibleStreak(s, '2026-12-05')).toBe(4);
    expect(visibleStreak(s, '2026-12-06')).toBe(4);
    expect(visibleStreak(s, '2026-12-07')).toBe(0);
    expect(visibleStreak({ count: 0, last: null }, '2026-12-05')).toBe(0);
  });

  it('parses a missing or broken hash as no streak', () => {
    expect(parseStreakRecord({})).toEqual({ count: 0, last: null });
    expect(parseStreakRecord({ count: 'x', last: '2026-12-05' })).toEqual({
      count: 0,
      last: null,
    });
    expect(parseStreakRecord({ count: '3', last: '2026-12-05' })).toEqual({
      count: 3,
      last: '2026-12-05',
    });
  });
});

describe('lbScore', () => {
  it('orders by points, then faster solveMs, and decodes back', () => {
    const fast3 = lbScore(3, 12034);
    const slow3 = lbScore(3, 99999);
    const fast2 = lbScore(2, 1);
    const miss = lbScore(0, 500);
    expect(fast3).toBeGreaterThan(slow3);
    expect(slow3).toBeGreaterThan(fast2);
    expect(fast2).toBeGreaterThan(miss);
    expect(decodeLbScore(fast3)).toEqual({ points: 3, solveMs: 12034 });
    expect(decodeLbScore(lbScore(3, 0))).toEqual({ points: 3, solveMs: 0 });
    expect(decodeLbScore(miss)).toEqual({ points: 0, solveMs: 500 });
  });
});

describe('stats', () => {
  it('matches the api.md example and handles zero players', () => {
    expect(
      statsSummary({ guess1: 20, guess2: 18, guess3: 9, missed: 10 })
    ).toEqual({
      totalPlayers: 57,
      percents: { guess1: 35, guess2: 32, guess3: 16, missed: 18 },
    });
    expect(
      statsSummary({ guess1: 0, guess2: 0, guess3: 0, missed: 0 })
    ).toEqual({
      totalPlayers: 0,
      percents: { guess1: 0, guess2: 0, guess3: 0, missed: 0 },
    });
  });

  it('reads a missing or broken hash as zeros', () => {
    expect(
      parseStatsCounts({ guess1: '4', missed: 'x', guess3: '-2' })
    ).toEqual({
      guess1: 4,
      guess2: 0,
      guess3: 0,
      missed: 0,
    });
  });
});
