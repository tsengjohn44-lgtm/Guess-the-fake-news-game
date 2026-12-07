// Test-only stand-in for `@devvit/web/server` (redis, context, reddit) plus two
// fixture puzzles. Server tests mock the real modules with it:
//
//   vi.mock('@devvit/web/server', async () => {
//     const { fake } = await import('../testing/fakeDevvit');
//     return { redis: fake.redis, context: fake.context, reddit: fake.reddit };
//   });
//
// Nothing in the app imports this file, so it never reaches the server bundle.
import { vi } from 'vitest';
import type { Puzzle } from '../../shared/types';

export type FakeContext = {
  userId: string | undefined;
  username: string | undefined;
  postData: Record<string, unknown> | undefined;
  subredditName: string;
};

type ZMember = { member: string; score: number };

const hashes = new Map<string, Map<string, string>>();
const zsets = new Map<string, Map<string, number>>();

// Every call yields once, so parallel requests interleave like real I/O.
const tick = (): Promise<void> => Promise.resolve();

const hashOf = (key: string): Map<string, string> => {
  const existing = hashes.get(key);
  if (existing) return existing;
  const created = new Map<string, string>();
  hashes.set(key, created);
  return created;
};

/** Members lowest score first, ties by member name, like Redis. */
const sortedMembers = (key: string): ZMember[] =>
  [...(zsets.get(key) ?? new Map<string, number>())]
    .map(([member, score]) => ({ member, score }))
    .sort((a, b) =>
      a.score !== b.score ? a.score - b.score : a.member < b.member ? -1 : 1
    );

const redis = {
  async hGetAll(key: string): Promise<Record<string, string>> {
    await tick();
    return Object.fromEntries(hashes.get(key) ?? []);
  },
  async hSetNX(key: string, field: string, value: string): Promise<number> {
    await tick();
    const h = hashOf(key);
    if (h.has(field)) return 0;
    h.set(field, value);
    return 1;
  },
  async hSet(key: string, values: Record<string, string>): Promise<number> {
    await tick();
    const h = hashOf(key);
    let added = 0;
    for (const [field, value] of Object.entries(values)) {
      if (!h.has(field)) added++;
      h.set(field, value);
    }
    return added;
  },
  async hIncrBy(key: string, field: string, by: number): Promise<number> {
    await tick();
    const h = hashOf(key);
    const next = Number(h.get(field) ?? '0') + by;
    h.set(field, String(next));
    return next;
  },
  async del(...keys: string[]): Promise<void> {
    await tick();
    for (const key of keys) {
      hashes.delete(key);
      zsets.delete(key);
    }
  },
  async zAdd(key: string, ...members: ZMember[]): Promise<number> {
    await tick();
    const z = zsets.get(key) ?? new Map<string, number>();
    zsets.set(key, z);
    let added = 0;
    for (const { member, score } of members) {
      if (!z.has(member)) added++;
      z.set(member, score);
    }
    return added;
  },
  /** Supports `{ by: 'rank' }` with optional `reverse`, which is all the server uses. */
  async zRange(
    key: string,
    start: number,
    stop: number,
    options?: { by: 'rank' | 'score' | 'lex'; reverse?: boolean }
  ): Promise<ZMember[]> {
    await tick();
    if (options !== undefined && options.by !== 'rank') {
      throw new Error('fake zRange only supports by: rank');
    }
    const all = sortedMembers(key);
    if (options?.reverse) all.reverse();
    return all.slice(start, stop < 0 ? undefined : stop + 1);
  },
  async zCard(key: string): Promise<number> {
    await tick();
    return zsets.get(key)?.size ?? 0;
  },
  async zRank(key: string, member: string): Promise<number | undefined> {
    await tick();
    const i = sortedMembers(key).findIndex((m) => m.member === member);
    return i === -1 ? undefined : i;
  },
  async zScore(key: string, member: string): Promise<number | undefined> {
    await tick();
    return zsets.get(key)?.get(member);
  },
};

const context: FakeContext = {
  userId: undefined,
  username: undefined,
  postData: undefined,
  subredditName: 'spotthefake_test',
};

let postCount = 0;
const defaultSubmit = async (opts: {
  title: string;
  postData?: Record<string, unknown>;
}): Promise<{ id: string; permalink: string; title: string }> => {
  await tick();
  postCount++;
  return {
    id: `t3_post${postCount}`,
    permalink: `/r/${context.subredditName}/comments/post${postCount}/spot_the_fake/`,
    title: opts.title,
  };
};

const reddit = {
  getCurrentUsername: async (): Promise<string | undefined> => context.username,
  submitCustomPost: vi.fn(defaultSubmit),
};

const day1: Puzzle = {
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
    {
      id: 'm5',
      from: 'c',
      time: '9:45 PM',
      text: 'C left the chat',
      leftChat: true,
    },
  ],
  fakeId: 'm4',
  fakeType: 'knowledge',
  hints: ['HINT_ONE', 'HINT_TWO'],
  explanation: 'EXPLANATION',
};
const day2: Puzzle = { ...day1, date: '2026-12-06', number: 2 };

/** Empty Redis, logged-out context, a fresh submitCustomPost mock. */
const reset = (): void => {
  hashes.clear();
  zsets.clear();
  context.userId = undefined;
  context.username = undefined;
  context.postData = undefined;
  postCount = 0;
  reddit.submitCustomPost.mockReset();
  reddit.submitCustomPost.mockImplementation(defaultSubmit);
};

export const fake = {
  hashes,
  zsets,
  redis,
  context,
  reddit,
  bank: [day1, day2],
  reset,
};
