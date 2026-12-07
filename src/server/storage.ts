// Every Redis read and write lives here (BUILD.md section 6).
//
// Keys:
//   play:{date}:{userId}  hash: startedAt, g1, g2, g3 ("{epochMs}:{messageId}")
//   lb:{date}             sorted set: member = username, score = lbScore(points, solveMs)
//   streak:{userId}       hash: count, last
//   stats:{date}          hash: guess1, guess2, guess3, missed
//   posted:{date}         hash: claimedAt, then postId + permalink once the post exists
import { redis } from '@devvit/web/server';
import type { LeaderboardEntry, Outcome } from '../shared/types';
import {
  STARTED_AT_FIELD,
  decodeLbScore,
  encodeGuess,
  guessField,
  lbScore,
  parsePlayRecord,
  parseStatsCounts,
  parseStreakRecord,
} from './play';
import type { GuessRecord, PlayRecord, StreakRecord } from './play';

const playKey = (date: string, userId: string): string =>
  `play:${date}:${userId}`;
const lbKey = (date: string): string => `lb:${date}`;
const streakKey = (userId: string): string => `streak:${userId}`;
const statsKey = (date: string): string => `stats:${date}`;
const postedKey = (date: string): string => `posted:${date}`;

export const loadPlay = async (
  date: string,
  userId: string
): Promise<PlayRecord> =>
  parsePlayRecord(await redis.hGetAll(playKey(date, userId)));

/** Save startedAt the first time only, so the timer starts at the first open (api.md rule 5). */
export const markStarted = async (
  date: string,
  userId: string,
  now: number
): Promise<void> => {
  await redis.hSetNX(playKey(date, userId), STARTED_AT_FIELD, String(now));
};

/**
 * Atomically claim guess slot `n` (1-based). Returns false if another request
 * already took it (a double tap), so no guess is ever counted twice.
 */
export const claimGuess = async (
  date: string,
  userId: string,
  n: number,
  guess: GuessRecord
): Promise<boolean> =>
  (await redis.hSetNX(
    playKey(date, userId),
    guessField(n),
    encodeGuess(guess)
  )) === 1;

export const loadStreak = async (userId: string): Promise<StreakRecord> =>
  parseStreakRecord(await redis.hGetAll(streakKey(userId)));

export const saveStreak = async (
  userId: string,
  streak: StreakRecord
): Promise<void> => {
  if (streak.last === null) return;
  await redis.hSet(streakKey(userId), {
    count: String(streak.count),
    last: streak.last,
  });
};

/** Add a finished round to the date's leaderboard and stats. Call once per play. */
export const recordFinish = async (finish: {
  date: string;
  username: string;
  points: number;
  solveMs: number;
  outcome: Outcome;
}): Promise<void> => {
  await Promise.all([
    redis.zAdd(lbKey(finish.date), {
      member: finish.username,
      score: lbScore(finish.points, finish.solveMs),
    }),
    redis.hIncrBy(statsKey(finish.date), finish.outcome, 1),
  ]);
};

/* ---------- Leaderboard and stats ---------- */

export type LeaderboardData = {
  top: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  totalPlayers: number;
};

/** The best `size` players for `date`, plus `username`'s own entry if they finished. */
export const loadLeaderboard = async (
  date: string,
  size: number,
  username: string | undefined
): Promise<LeaderboardData> => {
  const key = lbKey(date);
  const [rows, totalPlayers, myRank, myScore] = await Promise.all([
    redis.zRange(key, 0, size - 1, { by: 'rank', reverse: true }),
    redis.zCard(key),
    username === undefined ? undefined : redis.zRank(key, username),
    username === undefined ? undefined : redis.zScore(key, username),
  ]);
  const entry = (
    rank: number,
    name: string,
    score: number
  ): LeaderboardEntry => {
    const { points, solveMs } = decodeLbScore(score);
    return { rank, username: name, score: points, solveMs };
  };
  const top = rows.map((row, i) => entry(i + 1, row.member, row.score));
  // zRank counts from the lowest score; the board is read highest first.
  const me =
    username !== undefined && myRank !== undefined && myScore !== undefined
      ? entry(totalPlayers - myRank, username, myScore)
      : null;
  return { top, me, totalPlayers };
};

export const loadStatsCounts = async (
  date: string
): Promise<Record<Outcome, number>> =>
  parseStatsCounts(await redis.hGetAll(statsKey(date)));

/* ---------- Daily post guard ---------- */

/**
 * A claim with no postId older than this is treated as a crashed run, so the
 * next scheduler run or a moderator can take it over.
 */
export const STALE_CLAIM_MS = 3 * 60 * 1000;

export type PostClaim =
  | { kind: 'claimed' }
  | { kind: 'posted'; postId: string; permalink: string | null }
  | { kind: 'busy' };

/**
 * Atomically claim the right to post `date`. Only one caller (scheduler, mod
 * menu or install trigger) gets `claimed`, so a date is never posted twice.
 */
export const claimPostDate = async (
  date: string,
  now: number
): Promise<PostClaim> => {
  const key = postedKey(date);
  if ((await redis.hSetNX(key, 'claimedAt', String(now))) === 1) {
    return { kind: 'claimed' };
  }
  const hash = await redis.hGetAll(key);
  if (hash.postId) {
    return {
      kind: 'posted',
      postId: hash.postId,
      permalink: hash.permalink || null,
    };
  }
  const claimedAt = Number(hash.claimedAt);
  if (
    hash.claimedAt !== undefined &&
    Number.isFinite(claimedAt) &&
    now - claimedAt > STALE_CLAIM_MS &&
    // One takeover per stale claim: the field name pins it to that claim.
    (await redis.hSetNX(key, `takeover:${hash.claimedAt}`, String(now))) === 1
  ) {
    await redis.hSet(key, { claimedAt: String(now) });
    return { kind: 'claimed' };
  }
  return { kind: 'busy' };
};

/** Record the created post, which turns the claim into a permanent guard. */
export const savePostedDate = async (
  date: string,
  post: { id: string; permalink: string }
): Promise<void> => {
  await redis.hSet(postedKey(date), {
    postId: post.id,
    permalink: post.permalink,
  });
};

/** Drop a claim whose post failed, so the next try can post the date. */
export const releasePostDate = async (date: string): Promise<void> => {
  await redis.del(postedKey(date));
};
