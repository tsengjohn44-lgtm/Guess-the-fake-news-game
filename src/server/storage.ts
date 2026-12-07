// Every Redis read and write lives here (BUILD.md section 6).
//
// Keys:
//   play:{date}:{userId}  hash: startedAt, g1, g2, g3 ("{epochMs}:{messageId}")
//   lb:{date}             sorted set: member = username, score = lbScore(points, solveMs)
//   streak:{userId}       hash: count, last
//   stats:{date}          hash: guess1, guess2, guess3, missed
import { redis } from '@devvit/web/server';
import type { Outcome } from '../shared/types';
import {
  STARTED_AT_FIELD,
  encodeGuess,
  guessField,
  lbScore,
  parsePlayRecord,
  parseStreakRecord,
} from './play';
import type { GuessRecord, PlayRecord, StreakRecord } from './play';

const playKey = (date: string, userId: string): string =>
  `play:${date}:${userId}`;
const lbKey = (date: string): string => `lb:${date}`;
const streakKey = (userId: string): string => `streak:${userId}`;
const statsKey = (date: string): string => `stats:${date}`;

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
