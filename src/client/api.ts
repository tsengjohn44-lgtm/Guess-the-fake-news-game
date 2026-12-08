// Client side of the contract in src/shared/api.md.
// Every response is checked against src/shared/types.ts before the UI sees it,
// so a bad reply shows an error state instead of crashing the game.
import { isCharacter, isFakeType, isMessage } from '../shared/game';
import type {
  ErrorCode,
  ErrorResponse,
  GuessRequest,
  GuessResponse,
  LeaderboardEntry,
  LeaderboardResponse,
  Outcome,
  PlayState,
  PlayStatus,
  PublicPuzzle,
  PuzzleResponse,
  Reveal,
  StatsResponse,
} from '../shared/types';

export type ApiResult<T> =
  { ok: true; data: T } | { ok: false; error: ErrorResponse };

/** Status and parsed JSON body (null if the body wasn't JSON). */
export type RawResponse = { status: number; body: unknown };

export type Transport = (
  path: string,
  init: RequestInit
) => Promise<RawResponse>;

/* ---------- Shape guards ---------- */

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');

const isNumberOrNull = (v: unknown): v is number | null =>
  v === null || typeof v === 'number';

const PLAY_STATUSES: readonly PlayStatus[] = [
  'new',
  'playing',
  'found',
  'missed',
];

const ERROR_CODES: readonly ErrorCode[] = [
  'not_logged_in',
  'no_puzzle',
  'invalid_message',
  'already_guessed',
  'round_over',
  'bad_request',
  'server_error',
];

const isPlayStatus = (v: unknown): v is PlayStatus =>
  typeof v === 'string' && PLAY_STATUSES.some((s) => s === v);

const isErrorCode = (v: unknown): v is ErrorCode =>
  typeof v === 'string' && ERROR_CODES.some((c) => c === v);

export const isReveal = (v: unknown): v is Reveal =>
  isRecord(v) &&
  typeof v.fakeId === 'string' &&
  isFakeType(v.fakeType) &&
  typeof v.explanation === 'string';

export const isPlayState = (v: unknown): v is PlayState =>
  isRecord(v) &&
  isPlayStatus(v.status) &&
  isStringArray(v.guesses) &&
  typeof v.guessesLeft === 'number' &&
  isStringArray(v.hints) &&
  isNumberOrNull(v.score) &&
  isNumberOrNull(v.solveMs) &&
  (v.reveal === null || isReveal(v.reveal));

const isPublicPuzzle = (v: unknown): v is PublicPuzzle =>
  isRecord(v) &&
  typeof v.date === 'string' &&
  typeof v.number === 'number' &&
  typeof v.title === 'string' &&
  Array.isArray(v.cast) &&
  v.cast.every(isCharacter) &&
  Array.isArray(v.messages) &&
  v.messages.every(isMessage);

export const isPuzzleResponse = (v: unknown): v is PuzzleResponse => {
  if (!isRecord(v)) return false;
  if (v.type === 'no_puzzle') return typeof v.message === 'string';
  return (
    v.type === 'puzzle' &&
    isPublicPuzzle(v.puzzle) &&
    isPlayState(v.play) &&
    (v.username === null || typeof v.username === 'string') &&
    typeof v.streak === 'number'
  );
};

export const isGuessResponse = (v: unknown): v is GuessResponse =>
  isRecord(v) &&
  v.type === 'guess' &&
  typeof v.correct === 'boolean' &&
  typeof v.guessesLeft === 'number' &&
  (v.hint === undefined || typeof v.hint === 'string') &&
  (v.reveal === undefined || isReveal(v.reveal)) &&
  isPlayState(v.play) &&
  typeof v.streak === 'number';

const isLeaderboardEntry = (v: unknown): v is LeaderboardEntry =>
  isRecord(v) &&
  typeof v.rank === 'number' &&
  typeof v.username === 'string' &&
  typeof v.score === 'number' &&
  typeof v.solveMs === 'number';

export const isLeaderboardResponse = (v: unknown): v is LeaderboardResponse =>
  isRecord(v) &&
  v.type === 'leaderboard' &&
  typeof v.date === 'string' &&
  Array.isArray(v.top) &&
  v.top.every(isLeaderboardEntry) &&
  (v.me === null || isLeaderboardEntry(v.me)) &&
  typeof v.totalPlayers === 'number';

const OUTCOMES: readonly Outcome[] = ['guess1', 'guess2', 'guess3', 'missed'];

const isOutcomeNumbers = (v: unknown): v is Record<Outcome, number> =>
  isRecord(v) && OUTCOMES.every((o) => typeof v[o] === 'number');

export const isStatsResponse = (v: unknown): v is StatsResponse =>
  isRecord(v) &&
  v.type === 'stats' &&
  typeof v.date === 'string' &&
  typeof v.totalPlayers === 'number' &&
  isOutcomeNumbers(v.counts) &&
  isOutcomeNumbers(v.percents);

export const isErrorResponse = (v: unknown): v is ErrorResponse =>
  isRecord(v) &&
  v.type === 'error' &&
  isErrorCode(v.code) &&
  typeof v.message === 'string';

/* ---------- Requests ---------- */

const fail = <T>(code: ErrorCode, message: string): ApiResult<T> => ({
  ok: false,
  error: { type: 'error', code, message },
});

/** Turns a raw reply into a typed result. Exported for tests. */
export const toResult = <T>(
  raw: RawResponse,
  guard: (v: unknown) => v is T
): ApiResult<T> => {
  if (isErrorResponse(raw.body)) return { ok: false, error: raw.body };
  if (raw.status === 401) return fail('not_logged_in', 'Log in to play.');
  if (raw.status < 200 || raw.status >= 300) {
    return fail('server_error', `Something went wrong (error ${raw.status}).`);
  }
  if (guard(raw.body)) return { ok: true, data: raw.body };
  return fail(
    'server_error',
    "The game got a reply it didn't understand. Try again in a moment."
  );
};

const httpTransport: Transport = async (path, init) => {
  const res = await fetch(path, init);
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // Not JSON. toResult falls back to the status code.
  }
  return { status: res.status, body };
};

// `vite build --mode mock` swaps in the local mock. In a normal build this branch is
// removed at build time, so the mock (and its sample answer) never ships.
const getTransport = async (): Promise<Transport> => {
  if (import.meta.env.MODE === 'mock') {
    const { mockTransport } = await import('./mock/mockApi');
    return mockTransport;
  }
  return httpTransport;
};

const call = async <T>(
  path: string,
  init: RequestInit,
  guard: (v: unknown) => v is T
): Promise<ApiResult<T>> => {
  try {
    const send = await getTransport();
    return toResult(await send(path, init), guard);
  } catch {
    return fail(
      'server_error',
      "Couldn't reach the game. Check your connection and try again."
    );
  }
};

const get = <T>(path: string, guard: (v: unknown) => v is T) =>
  call(path, { method: 'GET', headers: { Accept: 'application/json' } }, guard);

/** GET /api/puzzle */
export const getPuzzle = (): Promise<ApiResult<PuzzleResponse>> =>
  get('/api/puzzle', isPuzzleResponse);

/** GET /api/leaderboard. Only call it after the round is over. */
export const getLeaderboard = (): Promise<ApiResult<LeaderboardResponse>> =>
  get('/api/leaderboard', isLeaderboardResponse);

/** GET /api/stats. Only call it after the round is over. */
export const getStats = (): Promise<ApiResult<StatsResponse>> =>
  get('/api/stats', isStatsResponse);

/** POST /api/guess */
export const sendGuess = (
  messageId: string
): Promise<ApiResult<GuessResponse>> => {
  const body: GuessRequest = { messageId };
  return call(
    '/api/guess',
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
    isGuessResponse
  );
};
