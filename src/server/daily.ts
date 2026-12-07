// The daily post. The scheduler task, the mod menu fallback and the install
// trigger all call postDailyPuzzle, and the posted:{date} guard in storage.ts
// makes sure each date is posted at most once.
import { reddit } from '@devvit/web/server';
import { GAME_NAME, utcDate } from '../shared/game';
import type { Puzzle } from '../shared/types';
import { bank } from './bank';
import { findPuzzle } from './puzzles';
import { claimPostDate, releasePostDate, savePostedDate } from './storage';

export type DailyPostResult =
  | { status: 'posted'; date: string; postId: string; url: string }
  | {
      status: 'already_posted';
      date: string;
      postId: string;
      url: string | null;
    }
  /** Another run is creating this date's post right now. */
  | { status: 'busy'; date: string }
  /** The bank has no puzzle for this date, so nothing was posted. */
  | { status: 'no_puzzle'; date: string };

/** e.g. "Spot the Fake #3: The Group Project". */
export const postTitle = (puzzle: Puzzle): string =>
  `${GAME_NAME} #${puzzle.number}: ${puzzle.title}`;

const fullUrl = (permalink: string): string =>
  permalink.startsWith('http')
    ? permalink
    : `https://www.reddit.com${permalink}`;

/**
 * If the scheduler fires a little before 00:00 UTC, it still means "the new day".
 * The mod menu uses the plain UTC date.
 */
const SCHEDULER_LEAD_MS = 10 * 60 * 1000;

export const scheduledPostDate = (now: Date = new Date()): string =>
  utcDate(new Date(now.getTime() + SCHEDULER_LEAD_MS));

/**
 * Create the post for `date` with `postData: { date }`, unless that date is
 * already posted or the bank has no puzzle for it. Throws if Reddit refuses the
 * post (the claim is released first, so a retry can post it).
 */
export const postDailyPuzzle = async (
  date: string
): Promise<DailyPostResult> => {
  const puzzle = findPuzzle(bank, date);
  if (puzzle === undefined) return { status: 'no_puzzle', date };

  const claim = await claimPostDate(date, Date.now());
  if (claim.kind === 'posted') {
    return {
      status: 'already_posted',
      date,
      postId: claim.postId,
      url: claim.permalink === null ? null : fullUrl(claim.permalink),
    };
  }
  if (claim.kind === 'busy') return { status: 'busy', date };

  let post;
  try {
    post = await reddit.submitCustomPost({
      title: postTitle(puzzle),
      postData: { date },
    });
  } catch (error) {
    try {
      await releasePostDate(date);
    } catch (releaseError) {
      console.error(
        `daily post ${date}: could not release the claim`,
        releaseError
      );
    }
    throw error;
  }

  // The post exists now. If saving the guard fails, the claim still blocks a
  // second post, so don't release it.
  await savePostedDate(date, { id: post.id, permalink: post.permalink });
  return {
    status: 'posted',
    date,
    postId: post.id,
    url: fullUrl(post.permalink),
  };
};
