// Pure view helpers shared by the client components. No React, so they're easy to test.
import { MAX_GUESSES } from '../shared/game';
import type {
  Character,
  FakeType,
  Outcome,
  PlayState,
  PlayStatus,
} from '../shared/types';
import type { ApiResult } from './api';

export const isRoundOver = (status: PlayStatus): boolean =>
  status === 'found' || status === 'missed';

/** How a chat bubble looks right now. */
export type BubbleState =
  | 'idle' // can be accused
  | 'selected' // tapped, waiting for Accuse
  | 'cleared' // accused and it was real
  | 'fake' // the fake, revealed after a miss
  | 'found'; // the fake, and the player found it

export const bubbleState = (
  messageId: string,
  play: Pick<PlayState, 'status' | 'guesses' | 'reveal'>,
  selectedId: string | null
): BubbleState => {
  if (play.reveal !== null && play.reveal.fakeId === messageId) {
    return play.status === 'found' ? 'found' : 'fake';
  }
  if (play.guesses.includes(messageId)) return 'cleared';
  if (messageId === selectedId) return 'selected';
  return 'idle';
};

/** Feedback line under the guess prompt. */
export type Notice = { tone: 'error' | 'info'; text: string };

/** "❌✅" style marks, matching buildShareText. Empty while the round is going. */
export const guessMarks = (
  play: Pick<PlayState, 'status' | 'guesses'>
): string => {
  if (play.status === 'found') {
    return '❌'.repeat(Math.max(play.guesses.length - 1, 0)) + '✅';
  }
  if (play.status === 'missed') return '❌'.repeat(MAX_GUESSES);
  return '';
};

/** 48210 → "48s", 125000 → "2m 05s". Null or bad input → "—". */
export const formatSolveTime = (ms: number | null): string => {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '—';
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total}s`;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
};

export const FAKE_TYPE_LABEL: Record<FakeType, string> = {
  contradiction: 'Contradiction',
  timeline: 'Timeline slip',
  voice: 'Out of character',
  knowledge: 'Knew too much',
};

const CAST_SLOTS = 5;

/** Character id → CSS color (a var from index.css), by cast order. */
export const castColors = (
  cast: readonly Character[]
): ReadonlyMap<string, string> =>
  new Map(cast.map((c, i) => [c.id, `var(--cast-${(i % CAST_SLOTS) + 1})`]));

/** Fallback color for a message whose sender isn't in the cast. */
export const UNKNOWN_COLOR = 'var(--muted)';

/* ---------- Leaderboard and stats ---------- */

/** The player's own outcome, matching the stats buckets. Null while playing. */
export const outcomeOf = (
  play: Pick<PlayState, 'status' | 'guesses'>
): Outcome | null => {
  if (play.status === 'missed') return 'missed';
  if (play.status !== 'found') return null;
  switch (play.guesses.length) {
    case 1:
      return 'guess1';
    case 2:
      return 'guess2';
    case 3:
      return 'guess3';
    default:
      return null;
  }
};

/** Stats rows, best first. `marks` matches the share text. */
export const OUTCOME_ROWS: readonly {
  outcome: Outcome;
  label: string;
  marks: string;
}[] = [
  { outcome: 'guess1', label: 'Guess 1', marks: '✅' },
  { outcome: 'guess2', label: 'Guess 2', marks: '❌✅' },
  { outcome: 'guess3', label: 'Guess 3', marks: '❌❌✅' },
  { outcome: 'missed', label: 'Missed', marks: '❌❌❌' },
];

/** Short phrase for "X% of players ..." */
export const OUTCOME_PHRASE: Record<Outcome, string> = {
  guess1: 'found it on guess 1',
  guess2: 'found it on guess 2',
  guess3: 'found it on guess 3',
  missed: "didn't find it",
};

/** Data that loads after the screen shows. */
export type Loadable<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T };

export const toLoadable = <T>(res: ApiResult<T>): Loadable<T> =>
  res.ok
    ? { status: 'ready', data: res.data }
    : { status: 'error', message: res.error.message };

/* ---------- Time ---------- */

/** Milliseconds from `now` until the next 00:00 UTC, when the next chat drops. */
export const msUntilNextUtcMidnight = (now: Date): number => {
  const next = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1
  );
  return next - now.getTime();
};

/** 11_520_000 → "3h 12m", 600_000 → "10m", under a minute → "less than a minute". */
export const formatCountdown = (ms: number): string => {
  if (!Number.isFinite(ms) || ms < 60_000) return 'less than a minute';
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes % 60}m`;
};

/** How long "X is typing…" shows before a message lands. Longer texts type longer. */
export const typingDelay = (text: string): number =>
  Math.min(Math.max(180 + text.length * 5, 260), 520);

/** "today" for today's puzzle date, otherwise a short date like "Dec 5". */
export const dayLabel = (date: string, today: string): string => {
  if (date === today) return 'today';
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(ms)) return date;
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
};
