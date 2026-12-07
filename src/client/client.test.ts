import { describe, expect, it } from 'vitest';
import { buildShareText } from '../shared/game';
import type { PlayState } from '../shared/types';
import {
  isGuessResponse,
  isPuzzleResponse,
  toResult,
  type RawResponse,
} from './api';
import {
  bubbleState,
  castColors,
  formatSolveTime,
  guessMarks,
  isRoundOver,
} from './helpers';
import { createMockServer, memoryStore, mockPuzzle } from './mock/mockApi';

const play = (over: Partial<PlayState> = {}): PlayState => ({
  status: 'new',
  guesses: [],
  guessesLeft: 3,
  hints: [],
  score: null,
  solveMs: null,
  reveal: null,
  ...over,
});

describe('helpers', () => {
  it('formats solve time', () => {
    expect(formatSolveTime(null)).toBe('—');
    expect(formatSolveTime(-5)).toBe('—');
    expect(formatSolveTime(48210)).toBe('48s');
    expect(formatSolveTime(125000)).toBe('2m 05s');
    expect(formatSolveTime(3_700_000)).toBe('1h 1m');
  });

  it('knows when the round is over', () => {
    expect(isRoundOver('new')).toBe(false);
    expect(isRoundOver('playing')).toBe(false);
    expect(isRoundOver('found')).toBe(true);
    expect(isRoundOver('missed')).toBe(true);
  });

  it('derives bubble states, reveal first', () => {
    const reveal = {
      fakeId: 'm7',
      fakeType: 'knowledge' as const,
      explanation: 'x',
    };
    const mid = play({ status: 'playing', guesses: ['m2'] });
    expect(bubbleState('m2', mid, null)).toBe('cleared');
    expect(bubbleState('m3', mid, 'm3')).toBe('selected');
    expect(bubbleState('m4', mid, 'm3')).toBe('idle');
    const found = play({ status: 'found', guesses: ['m2', 'm7'], reveal });
    expect(bubbleState('m7', found, null)).toBe('found');
    const missed = play({
      status: 'missed',
      guesses: ['m1', 'm2', 'm3'],
      reveal,
    });
    expect(bubbleState('m7', missed, null)).toBe('fake');
    expect(bubbleState('m1', missed, null)).toBe('cleared');
  });

  it('marks match the share text', () => {
    const found = play({ status: 'found', guesses: ['m2', 'm7'] });
    expect(guessMarks(found)).toBe('❌✅');
    expect(buildShareText(1, found, 4)).toContain(guessMarks(found));
    expect(
      guessMarks(play({ status: 'missed', guesses: ['a', 'b', 'c'] }))
    ).toBe('❌❌❌');
    expect(guessMarks(play({ status: 'playing', guesses: ['a'] }))).toBe('');
  });

  it('gives each cast member a color slot in order', () => {
    const colors = castColors(mockPuzzle('2026-12-07').cast);
    expect(colors.get('maya')).toBe('var(--cast-1)');
    expect(colors.get('jo')).toBe('var(--cast-4)');
  });
});

describe('api.toResult', () => {
  const ok = (body: unknown): RawResponse => ({ status: 200, body });

  it('passes through contract error bodies', () => {
    const res = toResult(
      {
        status: 401,
        body: {
          type: 'error',
          code: 'not_logged_in',
          message: 'Log in to play.',
        },
      },
      isGuessResponse
    );
    expect(res).toEqual({
      ok: false,
      error: {
        type: 'error',
        code: 'not_logged_in',
        message: 'Log in to play.',
      },
    });
  });

  it('turns non-JSON failures into server_error', () => {
    const res = toResult({ status: 502, body: null }, isPuzzleResponse);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe('server_error');
  });

  it('rejects a reply that does not match the contract', () => {
    const res = toResult(ok({ type: 'puzzle', puzzle: {} }), isPuzzleResponse);
    expect(res.ok).toBe(false);
  });

  it('accepts no_puzzle', () => {
    const res = toResult(
      ok({ type: 'no_puzzle', message: 'New puzzle tomorrow!' }),
      isPuzzleResponse
    );
    expect(res.ok).toBe(true);
  });
});

describe('mock server (api.md shapes and rules)', () => {
  const DATE = '2026-12-07';
  const setup = (loggedIn = true) => {
    let now = 1_000_000;
    const server = createMockServer({
      store: memoryStore(),
      puzzle: mockPuzzle(DATE),
      loggedIn,
      failFirstLoad: false,
      now: () => now,
    });
    const get = () => server.handle('/api/puzzle', { method: 'GET' });
    const guess = (messageId: string) =>
      server.handle('/api/guess', {
        method: 'POST',
        body: JSON.stringify({ messageId }),
      });
    const tick = (ms: number) => {
      now += ms;
    };
    return { get, guess, tick };
  };

  it('never sends server-only fields with the puzzle', () => {
    const { get } = setup();
    const raw = get();
    expect(isPuzzleResponse(raw.body)).toBe(true);
    const text = JSON.stringify(raw.body);
    for (const leak of [
      'fakeId',
      'fakeType',
      'explanation',
      'Check what time',
    ]) {
      expect(text).not.toContain(leak);
    }
  });

  it('unlocks hints one at a time and restores progress on reload', () => {
    const { get, guess } = setup();
    get();
    const first = guess('m2');
    expect(isGuessResponse(first.body)).toBe(true);
    if (!isGuessResponse(first.body)) return;
    expect(first.body.correct).toBe(false);
    expect(first.body.play.hints).toHaveLength(1);
    expect(first.body.hint).toBe(first.body.play.hints[0]);
    expect(first.body.reveal).toBeUndefined();

    const reload = get().body;
    expect(isPuzzleResponse(reload)).toBe(true);
    if (!isPuzzleResponse(reload) || reload.type !== 'puzzle') return;
    expect(reload.play).toMatchObject({
      status: 'playing',
      guesses: ['m2'],
      guessesLeft: 2,
    });
  });

  it('scores a find on guess 2 and reveals the answer', () => {
    const { get, guess, tick } = setup();
    get();
    guess('m2');
    tick(48_210);
    const raw = guess('m7');
    if (!isGuessResponse(raw.body)) throw new Error('bad shape');
    expect(raw.body.correct).toBe(true);
    expect(raw.body.play).toMatchObject({
      status: 'found',
      score: 2,
      solveMs: 48_210,
    });
    expect(raw.body.reveal?.fakeId).toBe('m7');
    expect(raw.body.streak).toBe(4);
  });

  it('misses after 3 wrong guesses with no third hint', () => {
    const { get, guess } = setup();
    get();
    guess('m1');
    guess('m2');
    const raw = guess('m3');
    if (!isGuessResponse(raw.body)) throw new Error('bad shape');
    expect(raw.body.hint).toBeUndefined();
    expect(raw.body.play).toMatchObject({
      status: 'missed',
      score: 0,
      guessesLeft: 0,
    });
    expect(raw.body.play.hints).toHaveLength(2);
    expect(guess('m4').status).toBe(409);
  });

  it('returns the contract error codes', () => {
    const { get, guess } = setup();
    get();
    expect(guess('m9').status).toBe(400); // leftChat line
    guess('m2');
    const again = guess('m2');
    expect(again.status).toBe(400);
    expect(again.body).toMatchObject({ code: 'already_guessed' });

    const loggedOut = setup(false);
    const lo = loggedOut.get().body;
    expect(lo).toMatchObject({
      username: null,
      streak: 0,
      play: { status: 'new' },
    });
    expect(loggedOut.guess('m2').status).toBe(401);
  });
});
