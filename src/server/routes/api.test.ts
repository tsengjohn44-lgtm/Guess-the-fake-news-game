// Route tests: real Hono routes and game logic, with Devvit's redis/context/reddit
// replaced by an in-memory fake and the bank replaced by fixture puzzles.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lbScore } from '../play';
import { recordFinish } from '../storage';
import { fake } from '../testing/fakeDevvit';
import { api } from './api';

vi.mock('@devvit/web/server', async () => {
  const { fake } = await import('../testing/fakeDevvit');
  return { redis: fake.redis, context: fake.context, reddit: fake.reddit };
});
vi.mock('../bank', async () => ({
  bank: (await import('../testing/fakeDevvit')).fake.bank,
}));

const SECRETS = [
  'fakeId',
  'fakeType',
  'knowledge',
  'explanation',
  'EXPLANATION',
];

const getPuzzle = () => api.request('/puzzle');
const guess = (messageId: unknown) =>
  api.request('/guess', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messageId }),
  });

const at = (iso: string) => vi.setSystemTime(new Date(iso));

const logIn = (userId = 't2_alice', username = 'alice') => {
  fake.context.userId = userId;
  fake.context.username = username;
};

const play = (date: string, userId = 't2_alice') =>
  fake.hashes.get(`play:${date}:${userId}`);

beforeEach(() => {
  fake.reset();
  fake.context.postData = { date: '2026-12-05' };
  vi.useFakeTimers({ toFake: ['Date'] });
  at('2026-12-05T12:00:00Z');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('GET /api/puzzle', () => {
  it('shows the chat to logged-out viewers without saving anything', async () => {
    const res = await getPuzzle();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      type: 'puzzle',
      username: null,
      streak: 0,
      play: {
        status: 'new',
        guesses: [],
        guessesLeft: 3,
        hints: [],
        reveal: null,
      },
    });
    expect(body.puzzle.messages).toHaveLength(5);
    expect(fake.hashes.size).toBe(0);
  });

  it('never sends the answer, explanation or hints before a guess', async () => {
    logIn();
    const text = await (await getPuzzle()).text();
    for (const secret of [...SECRETS, 'HINT_ONE', 'HINT_TWO']) {
      expect(text).not.toContain(secret);
    }
  });

  it('starts the timer on the first open only', async () => {
    logIn();
    await getPuzzle();
    const first = play('2026-12-05')?.get('startedAt');
    expect(first).toBe(String(Date.parse('2026-12-05T12:00:00Z')));
    at('2026-12-05T13:00:00Z');
    await getPuzzle();
    expect(play('2026-12-05')?.get('startedAt')).toBe(first);
  });

  it('returns no_puzzle (200) when the bank has no puzzle for the date', async () => {
    fake.context.postData = undefined;
    at('2026-12-20T12:00:00Z');
    const res = await getPuzzle();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      type: 'no_puzzle',
      message: 'New puzzle tomorrow!',
    });
  });

  it("uses today's UTC date when the post has no postData", async () => {
    fake.context.postData = undefined;
    at('2026-12-06T00:30:00Z');
    const body = await (await getPuzzle()).json();
    expect(body.puzzle.number).toBe(2);
  });
});

describe('POST /api/guess', () => {
  it('plays a full round: hints one at a time, reveal only at the end, refresh restores', async () => {
    logIn();
    await getPuzzle();

    at('2026-12-05T12:00:10Z');
    let res = await guess('m1');
    expect(res.status).toBe(200);
    let text = await res.text();
    expect(JSON.parse(text)).toMatchObject({
      type: 'guess',
      correct: false,
      guessesLeft: 2,
      hint: 'HINT_ONE',
      streak: 0,
      play: {
        status: 'playing',
        guesses: ['m1'],
        hints: ['HINT_ONE'],
        reveal: null,
      },
    });
    for (const secret of [...SECRETS, 'HINT_TWO'])
      expect(text).not.toContain(secret);

    // Refresh mid-round keeps progress.
    text = await (await getPuzzle()).text();
    expect(JSON.parse(text).play).toMatchObject({
      status: 'playing',
      guesses: ['m1'],
      guessesLeft: 2,
      hints: ['HINT_ONE'],
    });
    for (const secret of [...SECRETS, 'HINT_TWO'])
      expect(text).not.toContain(secret);

    res = await guess('m2');
    text = await res.text();
    expect(JSON.parse(text)).toMatchObject({
      correct: false,
      guessesLeft: 1,
      hint: 'HINT_TWO',
      play: { hints: ['HINT_ONE', 'HINT_TWO'], reveal: null },
    });
    for (const secret of SECRETS) expect(text).not.toContain(secret);

    at('2026-12-05T12:00:48.210Z');
    res = await guess('m4');
    const done = await res.json();
    expect(done).toMatchObject({
      correct: true,
      guessesLeft: 0,
      reveal: {
        fakeId: 'm4',
        fakeType: 'knowledge',
        explanation: 'EXPLANATION',
      },
      streak: 1,
      play: {
        status: 'found',
        guesses: ['m1', 'm2', 'm4'],
        score: 1,
        solveMs: 48210,
      },
    });
    expect(done).not.toHaveProperty('hint');

    // Scored once: leaderboard, stats, streak.
    expect(fake.zsets.get('lb:2026-12-05')?.get('alice')).toBe(
      lbScore(1, 48210)
    );
    expect(fake.hashes.get('stats:2026-12-05')?.get('guess3')).toBe('1');
    expect(
      Object.fromEntries(fake.hashes.get('streak:t2_alice') ?? [])
    ).toEqual({
      count: '1',
      last: '2026-12-05',
    });

    // One play per day: no more guesses, and a refresh shows the result.
    res = await guess('m3');
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      type: 'error',
      code: 'round_over',
    });
    const after = await (await getPuzzle()).json();
    expect(after.play).toMatchObject({ status: 'found', score: 1 });
    expect(after.play.reveal.fakeId).toBe('m4');
    expect(after.streak).toBe(1);
  });

  it('a third wrong guess reveals the answer with no hint and scores 0', async () => {
    logIn();
    await guess('m1');
    await guess('m2');
    const body = await (await guess('m3')).json();
    expect(body).toMatchObject({
      correct: false,
      guessesLeft: 0,
      reveal: { fakeId: 'm4' },
      play: { status: 'missed', score: 0 },
    });
    expect(body).not.toHaveProperty('hint');
    expect(fake.hashes.get('stats:2026-12-05')?.get('missed')).toBe('1');
    expect(fake.zsets.get('lb:2026-12-05')?.has('alice')).toBe(true);
  });

  it('starts the timer at the first guess if the puzzle was never loaded', async () => {
    logIn();
    const body = await (await guess('m4')).json();
    expect(body.play).toMatchObject({ status: 'found', score: 3, solveMs: 0 });
  });

  it('returns the contract error codes', async () => {
    let res = await guess('m1');
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({
      type: 'error',
      code: 'not_logged_in',
    });

    logIn();
    res = await api.request('/guess', { method: 'POST', body: 'not json' });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe('bad_request');
    for (const bad of [undefined, 7, '']) {
      res = await guess(bad);
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe('bad_request');
    }

    for (const id of ['m5', 'm99']) {
      res = await guess(id);
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe('invalid_message');
    }

    await guess('m1');
    res = await guess('m1');
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe('already_guessed');

    fake.context.postData = { date: '2026-12-25' };
    res = await guess('m1');
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe('no_puzzle');
  });

  it('a double tap on the answer scores the round once', async () => {
    logIn();
    const [a, b] = await Promise.all([guess('m4'), guess('m4')]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);
    expect(fake.zsets.get('lb:2026-12-05')?.size).toBe(1);
    expect(fake.hashes.get('stats:2026-12-05')?.get('guess1')).toBe('1');
  });

  it('parallel guesses take separate slots instead of overwriting each other', async () => {
    logIn();
    const [a, b] = await Promise.all([guess('m1'), guess('m2')]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const body = await (await getPuzzle()).json();
    expect([...body.play.guesses].sort()).toEqual(['m1', 'm2']);
    expect(body.play.hints).toEqual(['HINT_ONE', 'HINT_TWO']);
  });

  it('keeps separate players separate', async () => {
    logIn('t2_alice', 'alice');
    await guess('m4');
    logIn('t2_bob', 'bob');
    const body = await (await getPuzzle()).json();
    expect(body.play.status).toBe('new');
    expect(body.username).toBe('bob');
  });
});

describe('streak across days', () => {
  it('grows on consecutive dates and shows 0 after a missed day', async () => {
    logIn();
    expect((await (await guess('m4')).json()).streak).toBe(1);

    at('2026-12-06T09:00:00Z');
    fake.context.postData = { date: '2026-12-06' };
    expect((await (await getPuzzle()).json()).streak).toBe(1);
    expect((await (await guess('m4')).json()).streak).toBe(2);

    at('2026-12-08T09:00:00Z');
    expect((await (await getPuzzle()).json()).streak).toBe(0);
  });
});

describe('GET /api/leaderboard', () => {
  const finish = async (
    userId: string,
    username: string,
    guesses: string[],
    startIso: string,
    endIso: string
  ) => {
    logIn(userId, username);
    at(startIso);
    await getPuzzle();
    at(endIso);
    for (const id of guesses) await guess(id);
  };

  it('ranks by score, then faster time, and includes the viewer', async () => {
    await finish(
      't2_alice',
      'alice',
      ['m4'],
      '2026-12-05T12:00:00Z',
      '2026-12-05T12:00:12Z'
    );
    await finish(
      't2_bob',
      'bob',
      ['m4'],
      '2026-12-05T12:00:00Z',
      '2026-12-05T12:00:05Z'
    );
    await finish(
      't2_carol',
      'carol',
      ['m1', 'm2', 'm3'],
      '2026-12-05T12:00:00Z',
      '2026-12-05T12:00:30Z'
    );
    await finish(
      't2_dan',
      'dan',
      ['m1', 'm4'],
      '2026-12-05T12:00:00Z',
      '2026-12-05T12:00:01Z'
    );

    logIn('t2_alice', 'alice');
    const res = await api.request('/leaderboard');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      type: 'leaderboard',
      date: '2026-12-05',
      top: [
        { rank: 1, username: 'bob', score: 3, solveMs: 5000 },
        { rank: 2, username: 'alice', score: 3, solveMs: 12000 },
        { rank: 3, username: 'dan', score: 2, solveMs: 1000 },
        { rank: 4, username: 'carol', score: 0, solveMs: 30000 },
      ],
      me: { rank: 2, username: 'alice', score: 3, solveMs: 12000 },
      totalPlayers: 4,
    });
  });

  it('gives me: null to logged-out viewers and to players who have not finished', async () => {
    await finish(
      't2_bob',
      'bob',
      ['m4'],
      '2026-12-05T12:00:00Z',
      '2026-12-05T12:00:05Z'
    );
    fake.context.userId = undefined;
    fake.context.username = undefined;

    let body = await (await api.request('/leaderboard')).json();
    expect(body.me).toBeNull();
    expect(body.totalPlayers).toBe(1);

    logIn('t2_erin', 'erin');
    await guess('m1');
    body = await (await api.request('/leaderboard')).json();
    expect(body.me).toBeNull();
    expect(body.top).toHaveLength(1);
  });

  it('shows only the top 10, but still ranks the viewer below them', async () => {
    for (let i = 1; i <= 12; i++) {
      await recordFinish({
        date: '2026-12-05',
        username: `p${i}`,
        points: 3,
        solveMs: i * 1000,
        outcome: 'guess1',
      });
    }
    logIn('t2_p12', 'p12');
    const body = await (await api.request('/leaderboard')).json();
    expect(body.top).toHaveLength(10);
    expect(body.top[0]).toEqual({
      rank: 1,
      username: 'p1',
      score: 3,
      solveMs: 1000,
    });
    expect(body.top[9].username).toBe('p10');
    expect(body.me).toEqual({
      rank: 12,
      username: 'p12',
      score: 3,
      solveMs: 12000,
    });
    expect(body.totalPlayers).toBe(12);
  });

  it('returns no_puzzle (404) for a date with no puzzle', async () => {
    fake.context.postData = { date: '2026-12-25' };
    const res = await api.request('/leaderboard');
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe('no_puzzle');
  });
});

describe('GET /api/stats', () => {
  it('is all zeros before anyone finishes', async () => {
    const res = await api.request('/stats');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      type: 'stats',
      date: '2026-12-05',
      totalPlayers: 0,
      counts: { guess1: 0, guess2: 0, guess3: 0, missed: 0 },
      percents: { guess1: 0, guess2: 0, guess3: 0, missed: 0 },
    });
  });

  it('counts finished rounds by outcome, not rounds still going', async () => {
    logIn('t2_a', 'a');
    await guess('m4');
    logIn('t2_b', 'b');
    await guess('m4');
    logIn('t2_c', 'c');
    await guess('m1');
    await guess('m2');
    await guess('m3');
    logIn('t2_d', 'd');
    await guess('m1');

    const body = await (await api.request('/stats')).json();
    expect(body).toMatchObject({
      totalPlayers: 3,
      counts: { guess1: 2, guess2: 0, guess3: 0, missed: 1 },
      percents: { guess1: 67, guess2: 0, guess3: 0, missed: 33 },
    });
  });

  it('returns no_puzzle (404) for a date with no puzzle', async () => {
    fake.context.postData = { date: '2026-12-25' };
    const res = await api.request('/stats');
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe('no_puzzle');
  });
});
