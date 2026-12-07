// Pure view helpers shared by the client components. No React, so they're easy to test.
import { MAX_GUESSES } from '../shared/game';
import type {
  Character,
  FakeType,
  PlayState,
  PlayStatus,
} from '../shared/types';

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
