// Daily post: the posted-once guard, the scheduler task, the mod menu fallback
// and the install trigger, with Devvit replaced by the in-memory fake.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { postDailyPuzzle, postTitle, scheduledPostDate } from './daily';
import { menu } from './routes/menu';
import { scheduler } from './routes/scheduler';
import { triggers } from './routes/triggers';
import { STALE_CLAIM_MS } from './storage';
import { fake } from './testing/fakeDevvit';

vi.mock('@devvit/web/server', async () => {
  const { fake } = await import('./testing/fakeDevvit');
  return { redis: fake.redis, context: fake.context, reddit: fake.reddit };
});
vi.mock('./bank', async () => ({
  bank: (await import('./testing/fakeDevvit')).fake.bank,
}));

const at = (iso: string) => vi.setSystemTime(new Date(iso));
const guard = (date: string) =>
  Object.fromEntries(fake.hashes.get(`posted:${date}`) ?? []);
const submit = fake.reddit.submitCustomPost;
const URL1 =
  'https://www.reddit.com/r/spotthefake_test/comments/post1/spot_the_fake/';

const runTask = () =>
  scheduler.request('/daily-post', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'daily-post' }),
  });
const pressMenu = () =>
  menu.request('/post-today', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ location: 'subreddit', targetId: 't5_test' }),
  });

beforeEach(() => {
  fake.reset();
  vi.useFakeTimers({ toFake: ['Date'] });
  at('2026-12-05T15:00:00Z');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('scheduledPostDate', () => {
  it('treats a run just before 00:00 UTC as the new day', () => {
    expect(scheduledPostDate(new Date('2026-12-05T23:55:00Z'))).toBe(
      '2026-12-06'
    );
    expect(scheduledPostDate(new Date('2026-12-06T00:00:30Z'))).toBe(
      '2026-12-06'
    );
    expect(scheduledPostDate(new Date('2026-12-06T12:00:00Z'))).toBe(
      '2026-12-06'
    );
    expect(scheduledPostDate(new Date('2026-12-05T23:49:00Z'))).toBe(
      '2026-12-05'
    );
  });
});

describe('postDailyPuzzle', () => {
  it('creates the post with postData { date } and records the guard', async () => {
    const result = await postDailyPuzzle('2026-12-05');
    expect(result).toEqual({
      status: 'posted',
      date: '2026-12-05',
      postId: 't3_post1',
      url: URL1,
    });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith({
      title: 'Spot the Fake #1: Test Chat',
      postData: { date: '2026-12-05' },
    });
    expect(guard('2026-12-05')).toMatchObject({
      postId: 't3_post1',
      permalink: '/r/spotthefake_test/comments/post1/spot_the_fake/',
    });
  });

  it('refuses to post the same date twice', async () => {
    await postDailyPuzzle('2026-12-05');
    expect(await postDailyPuzzle('2026-12-05')).toEqual({
      status: 'already_posted',
      date: '2026-12-05',
      postId: 't3_post1',
      url: URL1,
    });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('posts once when several runs race for the same date', async () => {
    const results = await Promise.all([
      postDailyPuzzle('2026-12-05'),
      postDailyPuzzle('2026-12-05'),
      postDailyPuzzle('2026-12-05'),
    ]);
    expect(results.filter((r) => r.status === 'posted')).toHaveLength(1);
    for (const r of results) {
      expect(['posted', 'busy', 'already_posted']).toContain(r.status);
    }
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('posts nothing when the bank has no puzzle for the date', async () => {
    expect(await postDailyPuzzle('2026-12-25')).toEqual({
      status: 'no_puzzle',
      date: '2026-12-25',
    });
    expect(submit).not.toHaveBeenCalled();
    expect(fake.hashes.has('posted:2026-12-25')).toBe(false);
  });

  it('releases the claim when Reddit refuses the post, so a retry works', async () => {
    submit.mockRejectedValueOnce(new Error('reddit is down'));
    await expect(postDailyPuzzle('2026-12-05')).rejects.toThrow(
      'reddit is down'
    );
    expect(fake.hashes.has('posted:2026-12-05')).toBe(false);

    expect((await postDailyPuzzle('2026-12-05')).status).toBe('posted');
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it('waits on a fresh claim but takes over one left by a crashed run', async () => {
    const now = Date.now();
    await fake.redis.hSet('posted:2026-12-05', {
      claimedAt: String(now - 1000),
    });
    expect(await postDailyPuzzle('2026-12-05')).toEqual({
      status: 'busy',
      date: '2026-12-05',
    });
    expect(submit).not.toHaveBeenCalled();

    at(new Date(now + STALE_CLAIM_MS).toISOString());
    const results = await Promise.all([
      postDailyPuzzle('2026-12-05'),
      postDailyPuzzle('2026-12-05'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['busy', 'posted']);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('builds the title from the puzzle number and title', () => {
    const [day1] = fake.bank;
    if (day1 === undefined) throw new Error('fixture missing');
    expect(postTitle(day1)).toBe('Spot the Fake #1: Test Chat');
  });
});

describe('POST /internal/scheduler/daily-post', () => {
  it("posts the new day's puzzle once, even if it runs again", async () => {
    at('2026-12-05T23:59:30Z');
    let res = await runTask();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
    expect(submit).toHaveBeenCalledWith({
      title: 'Spot the Fake #2: Test Chat',
      postData: { date: '2026-12-06' },
    });

    at('2026-12-06T01:00:00Z');
    res = await runTask();
    expect(res.status).toBe(200);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('returns 500 and frees the date when posting fails', async () => {
    submit.mockRejectedValueOnce(new Error('reddit is down'));
    const res = await runTask();
    expect(res.status).toBe(500);
    expect(fake.hashes.has('posted:2026-12-05')).toBe(false);
  });

  it('does nothing when the bank has run out', async () => {
    at('2026-12-20T00:00:00Z');
    const res = await runTask();
    expect(res.status).toBe(200);
    expect(submit).not.toHaveBeenCalled();
  });
});

describe('POST /internal/menu/post-today (mod menu "Post today\'s puzzle")', () => {
  it('posts today and navigates to the new post', async () => {
    const res = await pressMenu();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      showToast: {
        text: 'Posted the puzzle for 2026-12-05.',
        appearance: 'success',
      },
      navigateTo: URL1,
    });
    expect(submit).toHaveBeenCalledWith({
      title: 'Spot the Fake #1: Test Chat',
      postData: { date: '2026-12-05' },
    });
  });

  it('shares the guard with the scheduler: no second post for the same date', async () => {
    at('2026-12-05T00:00:05Z');
    await runTask();
    at('2026-12-05T15:00:00Z');
    const res = await pressMenu();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      showToast: 'The puzzle for 2026-12-05 is already posted.',
      navigateTo: URL1,
    });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('tells the mod when the bank has no puzzle for today', async () => {
    at('2026-12-25T10:00:00Z');
    expect(await (await pressMenu()).json()).toEqual({
      showToast: "There's no puzzle in the bank for 2026-12-25.",
    });
    expect(submit).not.toHaveBeenCalled();
  });

  it('shows an error toast when Reddit refuses the post', async () => {
    submit.mockRejectedValueOnce(new Error('reddit is down'));
    const res = await pressMenu();
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      showToast: "Couldn't create the post for 2026-12-05. Try again.",
    });
  });
});

describe('POST /internal/triggers/on-app-install', () => {
  it("posts today's puzzle through the same guard", async () => {
    const res = await triggers.request('/on-app-install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'AppInstall' }),
    });
    expect(res.status).toBe(200);
    expect(submit).toHaveBeenCalledWith({
      title: 'Spot the Fake #1: Test Chat',
      postData: { date: '2026-12-05' },
    });
    expect((await (await pressMenu()).json()).showToast).toBe(
      'The puzzle for 2026-12-05 is already posted.'
    );
    expect(submit).toHaveBeenCalledTimes(1);
  });
});
