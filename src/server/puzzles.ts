// Load the bank, pick a puzzle by date, and strip server-only fields.
// Pure functions only: no Redis, no Devvit context. bank.ts holds the loaded bank.
import { isPuzzle, utcDate } from '../shared/game';
import type { Character, Message, PublicPuzzle, Puzzle } from '../shared/types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** A real calendar date written as "YYYY-MM-DD". */
export const isDateString = (v: unknown): v is string => {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return false;
  const at = new Date(`${v}T00:00:00Z`);
  // An invalid month gives an Invalid Date; Feb 30 rolls over to March 2.
  return !Number.isNaN(at.getTime()) && utcDate(at) === v;
};

/** The server can only run a puzzle whose fake is a real message that can be accused. */
const isPlayable = (p: Puzzle): boolean => {
  const fake = p.messages.find((m) => m.id === p.fakeId);
  return isDateString(p.date) && fake !== undefined && fake.leftChat !== true;
};

/**
 * Parse the text of content/puzzles.json. Entries with a wrong shape are skipped
 * and logged, so one bad puzzle can't take the whole game down.
 * `npm run validate:puzzles` is what blocks bad content at build time.
 */
export const parseBank = (text: string): Puzzle[] => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    console.error('content/puzzles.json is not valid JSON:', error);
    return [];
  }
  if (!Array.isArray(raw)) {
    console.error('content/puzzles.json must be a JSON array');
    return [];
  }
  const bank: Puzzle[] = [];
  raw.forEach((entry: unknown, index) => {
    if (isPuzzle(entry) && isPlayable(entry)) {
      bank.push(entry);
    } else {
      console.error(
        `content/puzzles.json: skipping the puzzle at index ${index} (wrong shape, bad date, or fakeId isn't an accusable message)`
      );
    }
  });
  return bank;
};

/** The puzzle live on `date`, if the bank has one. On a repeated date the first entry wins. */
export const findPuzzle = (
  bank: readonly Puzzle[],
  date: string
): Puzzle | undefined => bank.find((p) => p.date === date);

/**
 * Which puzzle a post shows: `postData.date` for daily posts, otherwise today's
 * UTC date (api.md rule 3).
 */
export const puzzleDateFor = (
  postData: unknown,
  now: Date = new Date()
): string =>
  isRecord(postData) && isDateString(postData.date)
    ? postData.date
    : utcDate(now);

const publicCharacter = (c: Character): Character => ({
  id: c.id,
  name: c.name,
  avatar: c.avatar,
  bio: c.bio,
  style: c.style,
});

const publicMessage = (m: Message): Message => {
  const out: Message = { id: m.id, from: m.from, time: m.time, text: m.text };
  if (m.leftChat === true) out.leftChat = true;
  return out;
};

/**
 * The only puzzle data the client receives before the round ends. Built field by
 * field (api.md rule 2), so extra fields in puzzles.json can never leak.
 */
export const toPublicPuzzle = (p: Puzzle): PublicPuzzle => ({
  date: p.date,
  number: p.number,
  title: p.title,
  cast: p.cast.map(publicCharacter),
  messages: p.messages.map(publicMessage),
});
