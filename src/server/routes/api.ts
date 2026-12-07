// Client-facing routes. Contract: src/shared/api.md. All answer checking happens here.
import { Hono } from 'hono';
import type { Context as HonoContext } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { utcDate } from '../../shared/game';
import type {
  ErrorCode,
  ErrorResponse,
  GuessResponse,
  LeaderboardResponse,
  PlayState,
  Puzzle,
  PuzzleResponse,
  StatsResponse,
} from '../../shared/types';
import { bank } from '../bank';
import { findPuzzle, puzzleDateFor, toPublicPuzzle } from '../puzzles';
import {
  checkGuess,
  freshPlayState,
  isOver,
  nextStreak,
  outcomeOf,
  statsSummary,
  toPlayState,
  visibleStreak,
} from '../play';
import {
  claimGuess,
  loadLeaderboard,
  loadPlay,
  loadStatsCounts,
  loadStreak,
  markStarted,
  recordFinish,
  saveStreak,
} from '../storage';

export const api = new Hono();

const ERRORS: Record<
  ErrorCode,
  { status: 400 | 401 | 404 | 409 | 500; message: string }
> = {
  not_logged_in: { status: 401, message: 'Log in to play.' },
  no_puzzle: { status: 404, message: 'No puzzle for this date.' },
  invalid_message: {
    status: 400,
    message: "That message isn't one you can accuse.",
  },
  already_guessed: {
    status: 400,
    message: 'You already accused that message.',
  },
  round_over: { status: 409, message: 'This round is over.' },
  bad_request: {
    status: 400,
    message: 'Send a JSON body like { "messageId": "m1" }.',
  },
  server_error: { status: 500, message: 'Something went wrong. Try again.' },
};

const fail = (c: HonoContext, code: ErrorCode) => {
  const { status, message } = ERRORS[code];
  return c.json<ErrorResponse>({ type: 'error', code, message }, status);
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const currentUsername = async (): Promise<string | undefined> =>
  context.username ?? (await reddit.getCurrentUsername());

/** The puzzle this post shows (api.md rule 3), or undefined if the bank has none. */
const puzzleForPost = (): Puzzle | undefined =>
  findPuzzle(bank, puzzleDateFor(context.postData));

/**
 * Score a round that just ended: leaderboard, stats and streak. Only the request
 * that claimed the final guess slot calls this, so it runs once per play.
 */
const finishRound = async (
  puzzle: Puzzle,
  userId: string,
  play: PlayState
): Promise<number> => {
  const username = (await currentUsername()) ?? userId;
  const streak = nextStreak(await loadStreak(userId), puzzle.date);
  await Promise.all([
    saveStreak(userId, streak),
    recordFinish({
      date: puzzle.date,
      username,
      points: play.score ?? 0,
      solveMs: play.solveMs ?? 0,
      outcome: outcomeOf(play),
    }),
  ]);
  return visibleStreak(streak, utcDate());
};

api.get('/puzzle', async (c) => {
  try {
    const puzzle = puzzleForPost();
    if (puzzle === undefined) {
      return c.json<PuzzleResponse>({
        type: 'no_puzzle',
        message: 'New puzzle tomorrow!',
      });
    }

    const { userId } = context;
    if (!userId) {
      return c.json<PuzzleResponse>({
        type: 'puzzle',
        puzzle: toPublicPuzzle(puzzle),
        play: freshPlayState(puzzle),
        username: null,
        streak: 0,
      });
    }

    await markStarted(puzzle.date, userId, Date.now());
    const [record, streak, username] = await Promise.all([
      loadPlay(puzzle.date, userId),
      loadStreak(userId),
      currentUsername(),
    ]);
    return c.json<PuzzleResponse>({
      type: 'puzzle',
      puzzle: toPublicPuzzle(puzzle),
      play: toPlayState(puzzle, record),
      username: username ?? null,
      streak: visibleStreak(streak, utcDate()),
    });
  } catch (error) {
    console.error('GET /api/puzzle failed:', error);
    return fail(c, 'server_error');
  }
});

/** Tries before giving up when parallel guesses keep taking the same slot. */
const CLAIM_ATTEMPTS = 3;

api.post('/guess', async (c) => {
  try {
    const { userId } = context;
    if (!userId) return fail(c, 'not_logged_in');

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return fail(c, 'bad_request');
    }
    if (
      !isRecord(body) ||
      typeof body.messageId !== 'string' ||
      body.messageId === ''
    ) {
      return fail(c, 'bad_request');
    }
    const messageId = body.messageId;

    const puzzle = puzzleForPost();
    if (puzzle === undefined) return fail(c, 'no_puzzle');

    // If the client guesses without loading the puzzle first, the timer starts now.
    await markStarted(puzzle.date, userId, Date.now());

    for (let attempt = 0; attempt < CLAIM_ATTEMPTS; attempt++) {
      const record = await loadPlay(puzzle.date, userId);
      const check = checkGuess(puzzle, record, messageId);
      if (!check.ok) return fail(c, check.code);

      const guess = { id: messageId, at: Date.now() };
      const slot = record.guesses.length + 1;
      if (!(await claimGuess(puzzle.date, userId, slot, guess))) {
        continue; // A parallel request took this slot. Re-read and check again.
      }

      const play = toPlayState(puzzle, {
        startedAt: record.startedAt,
        guesses: [...record.guesses, guess],
      });
      const streak = isOver(play.status)
        ? await finishRound(puzzle, userId, play)
        : visibleStreak(await loadStreak(userId), utcDate());

      const correct = messageId === puzzle.fakeId;
      const response: GuessResponse = {
        type: 'guess',
        correct,
        guessesLeft: play.guessesLeft,
        play,
        streak,
      };
      // Wrong guesses 1 and 2 unlock a hint. Wrong guess 3 ends the round instead.
      const hint = play.hints.at(-1);
      if (!correct && play.status === 'playing' && hint !== undefined) {
        response.hint = hint;
      }
      if (play.reveal !== null) response.reveal = play.reveal;
      return c.json<GuessResponse>(response);
    }

    console.error(
      `POST /api/guess: gave up after ${CLAIM_ATTEMPTS} slot conflicts`
    );
    return fail(c, 'server_error');
  } catch (error) {
    console.error('POST /api/guess failed:', error);
    return fail(c, 'server_error');
  }
});

const LEADERBOARD_SIZE = 10;

/** Top 10 for this post's date (higher score, then faster), plus the viewer's own rank. */
api.get('/leaderboard', async (c) => {
  try {
    const puzzle = puzzleForPost();
    if (puzzle === undefined) return fail(c, 'no_puzzle');
    const username = context.userId ? await currentUsername() : undefined;
    const board = await loadLeaderboard(
      puzzle.date,
      LEADERBOARD_SIZE,
      username
    );
    return c.json<LeaderboardResponse>({
      type: 'leaderboard',
      date: puzzle.date,
      top: board.top,
      me: board.me,
      totalPlayers: board.totalPlayers,
    });
  } catch (error) {
    console.error('GET /api/leaderboard failed:', error);
    return fail(c, 'server_error');
  }
});

/** How finished players did on this post's date. Gives nothing away about the answer. */
api.get('/stats', async (c) => {
  try {
    const puzzle = puzzleForPost();
    if (puzzle === undefined) return fail(c, 'no_puzzle');
    const counts = await loadStatsCounts(puzzle.date);
    const { totalPlayers, percents } = statsSummary(counts);
    return c.json<StatsResponse>({
      type: 'stats',
      date: puzzle.date,
      totalPlayers,
      counts,
      percents,
    });
  } catch (error) {
    console.error('GET /api/stats failed:', error);
    return fail(c, 'server_error');
  }
});
