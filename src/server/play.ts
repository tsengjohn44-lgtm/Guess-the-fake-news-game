// Server-side game rules. Pure functions only: storage.ts does the Redis work.
//
// A play is stored as the guesses alone (with timestamps), and everything else
// (status, hints, score, solveMs, reveal) is derived from them and the puzzle.
// So the only write per guess is claiming the next guess slot, which is atomic.
import { MAX_GUESSES, pointsFor, utcDate } from '../shared/game';
import type {
  ErrorCode,
  Outcome,
  PlayState,
  PlayStatus,
  Puzzle,
  Reveal,
} from '../shared/types';

/* ---------- Stored play ---------- */

export type GuessRecord = {
  /** Accused message id. */
  id: string;
  /** Epoch ms when the guess was made. */
  at: number;
};

export type PlayRecord = {
  /** Epoch ms of the first GET /api/puzzle (or first guess), null if never opened. */
  startedAt: number | null;
  /** In order, at most MAX_GUESSES. */
  guesses: GuessRecord[];
};

/** Redis hash field for guess slot n (1-based). */
export const guessField = (n: number): string => `g${n}`;

export const STARTED_AT_FIELD = 'startedAt';

export const encodeGuess = (g: GuessRecord): string => `${g.at}:${g.id}`;

const decodeGuess = (raw: string): GuessRecord | null => {
  const sep = raw.indexOf(':');
  if (sep < 1) return null;
  const at = Number(raw.slice(0, sep));
  const id = raw.slice(sep + 1);
  if (!Number.isFinite(at) || id === '') return null;
  return { id, at };
};

const toNumberOrNull = (raw: string | undefined): number | null => {
  if (raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

/** Read the `play:{date}:{userId}` hash. An empty hash is a fresh play. */
export const parsePlayRecord = (hash: Record<string, string>): PlayRecord => {
  const guesses: GuessRecord[] = [];
  for (let n = 1; n <= MAX_GUESSES; n++) {
    const raw = hash[guessField(n)];
    if (raw === undefined) break;
    const guess = decodeGuess(raw);
    if (guess === null) break;
    guesses.push(guess);
  }
  return { startedAt: toNumberOrNull(hash[STARTED_AT_FIELD]), guesses };
};

/* ---------- Derived state ---------- */

type RoundResult = {
  status: PlayStatus;
  /** Guesses that count (nothing after a correct one). */
  guesses: GuessRecord[];
  /** 1, 2 or 3 when found, otherwise null. */
  foundOn: number | null;
  /** Epoch ms of the guess that ended the round, otherwise null. */
  finishedAt: number | null;
};

const roundResult = (puzzle: Puzzle, record: PlayRecord): RoundResult => {
  const guesses = record.guesses.slice(0, MAX_GUESSES);
  const hit = guesses.findIndex((g) => g.id === puzzle.fakeId);
  if (hit !== -1) {
    const counted = guesses.slice(0, hit + 1);
    return {
      status: 'found',
      guesses: counted,
      foundOn: hit + 1,
      finishedAt: counted[hit]?.at ?? null,
    };
  }
  if (guesses.length >= MAX_GUESSES) {
    return {
      status: 'missed',
      guesses,
      foundOn: null,
      finishedAt: guesses[MAX_GUESSES - 1]?.at ?? null,
    };
  }
  return {
    status: guesses.length === 0 ? 'new' : 'playing',
    guesses,
    foundOn: null,
    finishedAt: null,
  };
};

export const isOver = (status: PlayStatus): boolean =>
  status === 'found' || status === 'missed';

const revealOf = (puzzle: Puzzle): Reveal => ({
  fakeId: puzzle.fakeId,
  fakeType: puzzle.fakeType,
  explanation: puzzle.explanation,
});

/**
 * The PlayState the client may see. Hints unlock one per wrong guess (max 2);
 * `reveal` (fakeId, fakeType, explanation) is null until the round is over.
 */
export const toPlayState = (puzzle: Puzzle, record: PlayRecord): PlayState => {
  const result = roundResult(puzzle, record);
  const guesses = result.guesses.map((g) => g.id);
  const wrong = result.status === 'found' ? guesses.length - 1 : guesses.length;
  const over = isOver(result.status);
  const firstAt = result.guesses[0]?.at ?? null;
  const startedAt = record.startedAt ?? firstAt;
  const solveMs =
    over && result.finishedAt !== null && startedAt !== null
      ? Math.max(0, result.finishedAt - startedAt)
      : null;
  return {
    status: result.status,
    guesses,
    guessesLeft: MAX_GUESSES - guesses.length,
    hints: puzzle.hints.slice(0, Math.min(wrong, puzzle.hints.length)),
    score: over ? pointsFor(result.foundOn) : null,
    solveMs,
    reveal: over ? revealOf(puzzle) : null,
  };
};

/** What a fresh, unsaved play looks like (logged-out viewers get this). */
export const freshPlayState = (puzzle: Puzzle): PlayState =>
  toPlayState(puzzle, { startedAt: null, guesses: [] });

export type GuessCheck =
  | { ok: true }
  | {
      ok: false;
      code: Extract<
        ErrorCode,
        'round_over' | 'invalid_message' | 'already_guessed'
      >;
    };

/** Can this user accuse `messageId` right now? */
export const checkGuess = (
  puzzle: Puzzle,
  record: PlayRecord,
  messageId: string
): GuessCheck => {
  const result = roundResult(puzzle, record);
  if (isOver(result.status)) return { ok: false, code: 'round_over' };
  const message = puzzle.messages.find((m) => m.id === messageId);
  if (message === undefined || message.leftChat === true) {
    return { ok: false, code: 'invalid_message' };
  }
  if (result.guesses.some((g) => g.id === messageId)) {
    return { ok: false, code: 'already_guessed' };
  }
  return { ok: true };
};

/** Bucket for `stats:{date}`. Only call it once the round is over. */
export const outcomeOf = (play: PlayState): Outcome => {
  if (play.status !== 'found') return 'missed';
  const n = play.guesses.length;
  if (n === 1) return 'guess1';
  if (n === 2) return 'guess2';
  return 'guess3';
};

/* ---------- Streak (api.md rule 8) ---------- */

export type StreakRecord = {
  count: number;
  /** Last finished puzzle date, "YYYY-MM-DD". */
  last: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** `date` shifted by `days` UTC days. */
export const addDays = (date: string, days: number): string =>
  utcDate(new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS));

export const parseStreakRecord = (
  hash: Record<string, string>
): StreakRecord => {
  const count = toNumberOrNull(hash.count);
  const last = hash.last;
  if (count === null || count < 1 || last === undefined || last === '') {
    return { count: 0, last: null };
  }
  return { count: Math.floor(count), last };
};

/**
 * Streak after finishing the puzzle for `finished`. D right after D-1 adds 1,
 * an older (or the same) date changes nothing, any other gap resets to 1.
 */
export const nextStreak = (
  streak: StreakRecord,
  finished: string
): StreakRecord => {
  if (streak.last !== null && streak.last >= finished) return streak;
  if (streak.last !== null && streak.last === addDays(finished, -1)) {
    return { count: streak.count + 1, last: finished };
  }
  return { count: 1, last: finished };
};

/** The streak to show: 0 if the last finished date is before yesterday (UTC). */
export const visibleStreak = (streak: StreakRecord, today: string): number =>
  streak.last !== null && streak.last >= addDays(today, -1) ? streak.count : 0;

/* ---------- Leaderboard score (api.md rule 9) ---------- */

/** Room for solveMs below each point: 1e12 ms is about 31 years. */
const LB_SCALE = 1e12;

/**
 * One sorted-set score that orders by points (higher first), then solveMs
 * (lower first). Read it with zRange reverse.
 */
export const lbScore = (points: number, solveMs: number): number =>
  points * LB_SCALE - Math.min(Math.max(0, Math.round(solveMs)), LB_SCALE - 1);

/** Inverse of lbScore, for the leaderboard route. */
export const decodeLbScore = (
  score: number
): { points: number; solveMs: number } => {
  const points = Math.max(0, Math.ceil(score / LB_SCALE));
  return { points, solveMs: points * LB_SCALE - score };
};

/* ---------- Stats ---------- */

const toCount = (raw: string | undefined): number => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

/** Read the `stats:{date}` hash. Missing or broken fields count as 0. */
export const parseStatsCounts = (
  hash: Record<string, string>
): Record<Outcome, number> => ({
  guess1: toCount(hash.guess1),
  guess2: toCount(hash.guess2),
  guess3: toCount(hash.guess3),
  missed: toCount(hash.missed),
});

/**
 * Whole-number percents of finished players per outcome, rounded one by one
 * (the api.md example 20/18/9/10 gives 35/32/16/18). All zeros with no players.
 */
export const statsSummary = (
  counts: Record<Outcome, number>
): { totalPlayers: number; percents: Record<Outcome, number> } => {
  const total = counts.guess1 + counts.guess2 + counts.guess3 + counts.missed;
  const pct = (n: number): number =>
    total === 0 ? 0 : Math.round((n * 100) / total);
  return {
    totalPlayers: total,
    percents: {
      guess1: pct(counts.guess1),
      guess2: pct(counts.guess2),
      guess3: pct(counts.guess3),
      missed: pct(counts.missed),
    },
  };
};
