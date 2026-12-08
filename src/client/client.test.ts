import { describe, expect, it } from 'vitest';
import { buildShareText } from '../shared/game';
import type { PlayState } from '../shared/types';
import {
  isGuessResponse,
  isLeaderboardResponse,
  isPuzzleResponse,
  isStatsResponse,
  toResult,
  type RawResponse,
} from './api';
import {
  bubbleState,
  castColors,
  dayLabel,
  formatCountdown,
  formatSolveTime,
  guessMarks,
  isRoundOver,
  msUntilNextUtcMidnight,
  outcomeOf,
  toLoadable,
  typingDelay,
} from './helpers';
import {
  createMockServer,
  memoryStore,
  mockPuzzle,
  SAMPLE_PLAYERS,
  type MockOptions,
} from './mock/mockApi';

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

describe('M3 helpers', () => {
  it('maps a finished round to its stats bucket', () => {
    expect(outcomeOf(play())).toBeNull();
    expect(outcomeOf(play({ status: 'playing', guesses: ['m1'] }))).toBeNull();
    expect(outcomeOf(play({ status: 'found', guesses: ['m7'] }))).toBe(
      'guess1'
    );
    expect(outcomeOf(play({ status: 'found', guesses: ['m1', 'm7'] }))).toBe(
      'guess2'
    );
    expect(
      outcomeOf(play({ status: 'found', guesses: ['m1', 'm2', 'm7'] }))
    ).toBe('guess3');
    expect(
      outcomeOf(play({ status: 'missed', guesses: ['m1', 'm2', 'm3'] }))
    ).toBe('missed');
  });

  it('counts down to the next 00:00 UTC', () => {
    const now = new Date(Date.UTC(2026, 11, 7, 20, 48, 0));
    expect(msUntilNextUtcMidnight(now)).toBe((3 * 60 + 12) * 60_000);
    // Month and year roll over.
    const nye = new Date(Date.UTC(2026, 11, 31, 23, 59, 0));
    expect(msUntilNextUtcMidnight(nye)).toBe(60_000);
    expect(formatCountdown(11_520_000)).toBe('3h 12m');
    expect(formatCountdown(600_000)).toBe('10m');
    expect(formatCountdown(59_000)).toBe('less than a minute');
  });

  it('keeps typing short and bounded', () => {
    expect(typingDelay('k')).toBe(260);
    expect(typingDelay('x'.repeat(500))).toBe(520);
    expect(typingDelay('x'.repeat(40))).toBeGreaterThan(typingDelay('x'));
  });

  it('labels the puzzle day', () => {
    expect(dayLabel('2026-12-07', '2026-12-07')).toBe('today');
    expect(dayLabel('2026-12-05', '2026-12-07')).toBe('Dec 5');
  });

  it('turns API results into loadable state', () => {
    expect(toLoadable({ ok: true, data: 1 })).toEqual({
      status: 'ready',
      data: 1,
    });
    expect(
      toLoadable({
        ok: false,
        error: { type: 'error', code: 'server_error', message: 'nope' },
      })
    ).toEqual({ status: 'error', message: 'nope' });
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

  it('checks the leaderboard and stats shapes from api.md', () => {
    const board = {
      type: 'leaderboard',
      date: '2026-12-05',
      top: [
        { rank: 1, username: 'quick_eyes', score: 3, solveMs: 12034 },
        { rank: 2, username: 'some_redditor', score: 2, solveMs: 48210 },
      ],
      me: { rank: 2, username: 'some_redditor', score: 2, solveMs: 48210 },
      totalPlayers: 57,
    };
    expect(isLeaderboardResponse(board)).toBe(true);
    expect(isLeaderboardResponse({ ...board, me: null })).toBe(true);
    expect(isLeaderboardResponse({ ...board, top: [{ rank: 1 }] })).toBe(false);

    const stats = {
      type: 'stats',
      date: '2026-12-05',
      totalPlayers: 57,
      counts: { guess1: 20, guess2: 18, guess3: 9, missed: 10 },
      percents: { guess1: 35, guess2: 32, guess3: 16, missed: 18 },
    };
    expect(isStatsResponse(stats)).toBe(true);
    expect(
      isStatsResponse({ ...stats, percents: { guess1: 35, guess2: 32 } })
    ).toBe(false);
    expect(isStatsResponse(board)).toBe(false);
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
  const setup = (loggedIn = true, opts: Partial<MockOptions> = {}) => {
    let now = 1_000_000;
    const server = createMockServer({
      store: memoryStore(),
      puzzle: mockPuzzle(DATE),
      loggedIn,
      failFirstLoad: false,
      failFirstBoards: false,
      others: SAMPLE_PLAYERS,
      now: () => now,
      ...opts,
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
    const board = () => server.handle('/api/leaderboard', { method: 'GET' });
    const stats = () => server.handle('/api/stats', { method: 'GET' });
    return { get, guess, tick, board, stats };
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

  it('ranks the player on the leaderboard once they finish', () => {
    const { get, guess, tick, board } = setup();
    get();
    const before = board().body;
    if (!isLeaderboardResponse(before)) throw new Error('bad shape');
    expect(before.me).toBeNull();
    expect(before.top).toHaveLength(10);
    expect(before.totalPlayers).toBe(SAMPLE_PLAYERS.length);

    guess('m2');
    tick(48_210);
    guess('m7');
    const after = board().body;
    if (!isLeaderboardResponse(after)) throw new Error('bad shape');
    // Four 3-pointers, then typo_hunter (2 pts, 27.5 s), then us (2 pts, 48.2 s).
    expect(after.me).toEqual({
      rank: 6,
      username: 'some_redditor',
      score: 2,
      solveMs: 48_210,
    });
    expect(after.totalPlayers).toBe(SAMPLE_PLAYERS.length + 1);
    const ranks = after.top.map((e) => e.rank);
    expect(ranks).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (let i = 1; i < after.top.length; i++) {
      const a = after.top[i - 1];
      const b = after.top[i];
      if (a === undefined || b === undefined) continue;
      expect(
        a.score > b.score || (a.score === b.score && a.solveMs <= b.solveMs)
      ).toBe(true);
    }
  });

  it('reports stats that add up', () => {
    const { get, guess, stats } = setup();
    get();
    guess('m7');
    const raw = stats().body;
    if (!isStatsResponse(raw)) throw new Error('bad shape');
    const { counts, totalPlayers } = raw;
    expect(counts.guess1 + counts.guess2 + counts.guess3 + counts.missed).toBe(
      totalPlayers
    );
    expect(counts.guess1).toBe(5); // four sample players + us
    expect(raw.percents.guess1).toBe(Math.round((5 * 100) / totalPlayers));
  });

  it('handles nobody else playing and a flaky first load', () => {
    const solo = setup(true, { others: [] });
    const empty = solo.stats().body;
    if (!isStatsResponse(empty)) throw new Error('bad shape');
    expect(empty.totalPlayers).toBe(0);
    expect(empty.percents).toEqual({
      guess1: 0,
      guess2: 0,
      guess3: 0,
      missed: 0,
    });

    const flaky = setup(true, { failFirstBoards: true });
    expect(flaky.board().status).toBe(500);
    expect(flaky.stats().status).toBe(500);
    expect(flaky.board().status).toBe(200);
    expect(flaky.stats().status).toBe(200);

    const none = setup(true, { puzzle: null });
    expect(none.board()).toMatchObject({
      status: 404,
      body: { code: 'no_puzzle' },
    });
  });
});
