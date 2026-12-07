// Validates content/puzzles.json: every rule in BUILD.md section 5, plus the shapes in src/shared/types.ts.
// Owned by the content lane.
//
//   npm run validate:puzzles             every rule; gaps are checked only between the dates in the bank
//   npm run validate:puzzles -- --full   also require a puzzle for every date FULL_START..FULL_END
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isFakeType, isPuzzle, utcDate } from '../src/shared/game';
import type { Character, FakeType, Message, Puzzle } from '../src/shared/types';

/** The dates the bank must cover before submission (checked only with --full). */
export const FULL_START = '2026-12-07';
export const FULL_END = '2026-12-20';

export type Options = { full: boolean };

export type Report = {
  /** Any error fails the build. */
  errors: string[];
  /** Printed, but they don't fail the build. */
  warnings: string[];
  /** Puzzles with the right shape (they may still have content errors). */
  puzzles: Puzzle[];
  /** Dates in FULL_START..FULL_END with no puzzle. An error only with --full. */
  missingForFull: string[];
};

/* ---------- small helpers ---------- */

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/;
const ID_RE = /^[a-z][a-z0-9_-]*$/;
const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isString = (v: unknown): v is string => typeof v === 'string';

const isBlank = (s: string): boolean => s.trim() === '';

/** Milliseconds for a real "YYYY-MM-DD" date at 00:00 UTC, otherwise null. */
const parseDate = (date: string): number | null => {
  if (!DATE_RE.test(date)) return null;
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(ms) || utcDate(new Date(ms)) !== date) return null;
  return ms;
};

/** Every date from `from` to `to`, both included. */
const datesBetween = (from: string, to: string): string[] => {
  const start = parseDate(from);
  const end = parseDate(to);
  if (start === null || end === null) return [];
  const out: string[] = [];
  for (let ms = start; ms <= end; ms += DAY_MS) out.push(utcDate(new Date(ms)));
  return out;
};

/** Minutes after midnight for "9:41 PM", otherwise null. */
const minutesOf = (time: string): number | null => {
  const m = TIME_RE.exec(time);
  if (m === null) return null;
  const hour = (Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0);
  return hour * 60 + Number(m[2]);
};

const isSingleEmoji = (s: string): boolean =>
  [...graphemes.segment(s)].length === 1 && EMOJI_RE.test(s);

/* ---------- shape: every field present, with the right type ---------- */

type FieldSpec = {
  required: boolean;
  check: (v: unknown) => boolean;
  want: string;
};

const required = (check: (v: unknown) => boolean, want: string): FieldSpec => ({
  required: true,
  check,
  want,
});

// Keyed by the shared types, so a new field in src/shared/types.ts fails typecheck here until it's handled.
const PUZZLE_FIELDS: Record<keyof Puzzle, FieldSpec> = {
  date: required(isString, 'a "YYYY-MM-DD" string'),
  number: required((v) => typeof v === 'number', 'a number'),
  title: required(isString, 'a string'),
  cast: required(Array.isArray, 'an array of characters'),
  messages: required(Array.isArray, 'an array of messages'),
  fakeId: required(isString, 'a message id (string)'),
  fakeType: required(
    isFakeType,
    'one of contradiction, timeline, voice, knowledge'
  ),
  hints: required(
    (v) => Array.isArray(v) && v.length === 2 && v.every(isString),
    'an array of exactly 2 strings'
  ),
  explanation: required(isString, 'a string'),
};

const CHARACTER_FIELDS: Record<keyof Character, FieldSpec> = {
  id: required(isString, 'a string'),
  name: required(isString, 'a string'),
  avatar: required(isString, 'a string (one emoji)'),
  bio: required(isString, 'a string'),
  style: required(isString, 'a string'),
};

const MESSAGE_FIELDS: Record<keyof Message, FieldSpec> = {
  id: required(isString, 'a string'),
  from: required(isString, 'a character id (string)'),
  time: required(isString, 'a string like "9:41 PM"'),
  text: required(isString, 'a string'),
  leftChat: {
    required: false,
    check: (v) => typeof v === 'boolean',
    want: 'true or false',
  },
};

const shapeErrors = (
  value: unknown,
  fields: Record<string, FieldSpec>,
  at: string
): string[] => {
  if (!isRecord(value)) return [`${at}: must be an object`];
  const out: string[] = [];
  for (const [key, spec] of Object.entries(fields)) {
    const v = value[key];
    if (v === undefined) {
      if (spec.required) out.push(`${at}: missing "${key}"`);
    } else if (!spec.check(v)) {
      out.push(`${at}: "${key}" must be ${spec.want}`);
    }
  }
  for (const key of Object.keys(value)) {
    if (!(key in fields)) {
      out.push(`${at}: unknown field "${key}" (a typo? nothing reads it)`);
    }
  }
  return out;
};

const puzzleShapeErrors = (raw: unknown, at: string): string[] => {
  const out = shapeErrors(raw, PUZZLE_FIELDS, at);
  if (!isRecord(raw)) return out;
  if (Array.isArray(raw.cast)) {
    const cast: unknown[] = raw.cast;
    cast.forEach((c, i) =>
      out.push(...shapeErrors(c, CHARACTER_FIELDS, `${at} cast[${i}]`))
    );
  }
  if (Array.isArray(raw.messages)) {
    const messages: unknown[] = raw.messages;
    messages.forEach((m, i) =>
      out.push(...shapeErrors(m, MESSAGE_FIELDS, `${at} messages[${i}]`))
    );
  }
  return out;
};

/* ---------- content rules for one puzzle ---------- */

const puzzleContentErrors = (p: Puzzle, at: string): string[] => {
  const out: string[] = [];
  const fail = (msg: string) => out.push(`${at}: ${msg}`);

  if (parseDate(p.date) === null)
    fail(`date "${p.date}" is not a real "YYYY-MM-DD" date`);
  if (!Number.isInteger(p.number) || p.number < 1) {
    fail(`number must be a whole number, 1 or more (got ${p.number})`);
  }
  if (isBlank(p.title)) fail('title is empty');

  if (p.cast.length < 3 || p.cast.length > 5) {
    fail(`cast has ${p.cast.length} characters; it needs 3 to 5`);
  }
  if (p.messages.length < 10 || p.messages.length > 14) {
    fail(`has ${p.messages.length} messages; it needs 10 to 14`);
  }

  // Cast
  const castIds = new Set<string>();
  const names = new Set<string>();
  const avatars = new Set<string>();
  p.cast.forEach((c, i) => {
    const who = `cast[${i}] "${c.id}"`;
    if (!ID_RE.test(c.id))
      fail(
        `${who}: id must be lowercase letters, digits, - or _ (e.g. "maya")`
      );
    if (castIds.has(c.id)) fail(`${who}: id is used by two characters`);
    castIds.add(c.id);
    if (isBlank(c.name)) fail(`${who}: name is empty`);
    else if (names.has(c.name))
      fail(`${who}: name "${c.name}" is used by two characters`);
    names.add(c.name);
    if (!isSingleEmoji(c.avatar))
      fail(`${who}: avatar must be a single emoji (got "${c.avatar}")`);
    else if (avatars.has(c.avatar))
      fail(`${who}: avatar ${c.avatar} is used by two characters`);
    avatars.add(c.avatar);
    if (isBlank(c.bio)) fail(`${who}: bio is empty`);
    if (isBlank(c.style)) fail(`${who}: style is empty`);
  });

  // Messages
  const messageIds = new Set<string>();
  const leftAt = new Map<string, string>(); // character id -> id of their "left the chat" line
  let lastMinutes: number | null = null;
  let crossedMidnight = false;
  p.messages.forEach((m, i) => {
    const where = `messages[${i}] "${m.id}"`;
    if (isBlank(m.id)) fail(`messages[${i}]: id is empty`);
    else if (messageIds.has(m.id)) fail(`${where}: id is used by two messages`);
    messageIds.add(m.id);
    if (!castIds.has(m.from))
      fail(`${where}: from "${m.from}" is not in the cast`);
    if (isBlank(m.text)) fail(`${where}: text is empty`);

    // Times are display only, but a clock that runs backwards looks like a timeline fake.
    const minutes = minutesOf(m.time);
    if (minutes === null) {
      fail(`${where}: time "${m.time}" must look like "9:41 PM"`);
    } else {
      if (lastMinutes !== null && minutes < lastMinutes) {
        const overnight =
          !crossedMidnight && lastMinutes >= 18 * 60 && minutes < 6 * 60;
        if (overnight) crossedMidnight = true;
        else
          fail(
            `${where}: time ${m.time} is earlier than the message before it`
          );
      }
      lastMinutes = minutes;
    }

    // After someone leaves, any message from them is provably fake, so it has to be THE fake.
    const leftLine = leftAt.get(m.from);
    if (m.leftChat === true) {
      if (leftLine !== undefined)
        fail(`${where}: "${m.from}" leaves the chat twice`);
      else leftAt.set(m.from, m.id);
    } else if (leftLine !== undefined) {
      if (m.id !== p.fakeId) {
        fail(
          `${where}: "${m.from}" sends this after leaving the chat (${leftLine}), which makes it a second provable fake`
        );
      } else if (p.fakeType !== 'timeline') {
        fail(
          `${where}: the fake is sent after "${m.from}" left the chat, so fakeType should be "timeline", not "${p.fakeType}"`
        );
      }
    }
  });

  // The fake
  const fake = p.messages.find((m) => m.id === p.fakeId);
  if (fake === undefined)
    fail(`fakeId "${p.fakeId}" doesn't match any message id`);
  else if (fake.leftChat === true) {
    fail(
      `fakeId "${p.fakeId}" is a "left the chat" line, which players can't accuse`
    );
  }

  // Hints and explanation
  const [hint1, hint2] = p.hints;
  if (isBlank(hint1)) fail('hints[0] is empty');
  if (isBlank(hint2)) fail('hints[1] is empty');
  if (!isBlank(hint1) && hint1.trim() === hint2.trim()) {
    fail(
      'the two hints are the same; hint 2 should be more specific than hint 1'
    );
  }
  if (isBlank(p.explanation)) fail('explanation is empty');

  return out;
};

/* ---------- the whole bank ---------- */

const labelFor = (raw: unknown, index: number): string =>
  isRecord(raw) && isString(raw.date) && raw.date !== ''
    ? `[${raw.date}]`
    : `[puzzle at index ${index}]`;

const listDates = (dates: string[]): string =>
  dates.length <= 6
    ? dates.join(', ')
    : `${dates.slice(0, 5).join(', ')} and ${dates.length - 5} more`;

export const validateBank = (bank: unknown, options: Options): Report => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const puzzles: Puzzle[] = [];

  if (!Array.isArray(bank)) {
    return {
      errors: ['content/puzzles.json must be a JSON array of puzzles'],
      warnings,
      puzzles,
      missingForFull: datesBetween(FULL_START, FULL_END),
    };
  }

  const items: unknown[] = bank;
  items.forEach((raw, index) => {
    const at = labelFor(raw, index);
    const shape = puzzleShapeErrors(raw, at);
    if (shape.length > 0) {
      errors.push(...shape);
      return;
    }
    if (!isPuzzle(raw)) {
      errors.push(
        `${at}: doesn't match the Puzzle type in src/shared/types.ts`
      );
      return;
    }
    errors.push(...puzzleContentErrors(raw, at));
    puzzles.push(raw);
  });

  // Repeated dates and numbers
  const byDate = new Map<string, Puzzle[]>();
  const byNumber = new Map<number, Puzzle[]>();
  for (const p of puzzles) {
    byDate.set(p.date, [...(byDate.get(p.date) ?? []), p]);
    byNumber.set(p.number, [...(byNumber.get(p.number) ?? []), p]);
  }
  for (const [date, list] of byDate) {
    if (list.length > 1)
      errors.push(`date ${date} is used by ${list.length} puzzles`);
  }
  for (const [number, list] of byNumber) {
    if (list.length > 1) {
      errors.push(
        `puzzle #${number} is used on ${list.map((p) => p.date).join(' and ')}`
      );
    }
  }

  // Walk the real dates in order: gaps, numbering, and fake-type rotation
  const dated = [...byDate.entries()]
    .map(([date, list]) => ({ date, ms: parseDate(date), puzzle: list[0] }))
    .flatMap((d) =>
      d.ms === null || d.puzzle === undefined
        ? []
        : [{ date: d.date, ms: d.ms, puzzle: d.puzzle }]
    )
    .sort((a, b) => a.ms - b.ms);

  for (let i = 1; i < dated.length; i++) {
    const prev = dated[i - 1];
    const cur = dated[i];
    if (prev === undefined || cur === undefined) continue;
    const days = Math.round((cur.ms - prev.ms) / DAY_MS);
    if (days > 1) {
      const missing = datesBetween(
        utcDate(new Date(prev.ms + DAY_MS)),
        utcDate(new Date(cur.ms - DAY_MS))
      );
      errors.push(
        `gap: no puzzle for ${listDates(missing)} (between ${prev.date} and ${cur.date})`
      );
    }
    if (cur.puzzle.number <= prev.puzzle.number) {
      errors.push(
        `numbers must go up with the date: ${cur.date} is #${cur.puzzle.number} but ${prev.date} is #${prev.puzzle.number}`
      );
    }
    if (days === 1 && cur.puzzle.fakeType === prev.puzzle.fakeType) {
      warnings.push(
        `${prev.date} and ${cur.date} are both "${cur.puzzle.fakeType}" fakes; rotate the four types (BUILD.md section 8)`
      );
    }
  }

  const missingForFull = datesBetween(FULL_START, FULL_END).filter(
    (d) => !byDate.has(d)
  );
  if (options.full && missingForFull.length > 0) {
    errors.push(
      `--full: no puzzle for ${listDates(missingForFull)} (every date ${FULL_START} to ${FULL_END} needs one)`
    );
  }

  return { errors, warnings, puzzles, missingForFull };
};

/* ---------- CLI ---------- */

const typeCounts = (puzzles: Puzzle[]): string => {
  const counts: Record<FakeType, number> = {
    contradiction: 0,
    timeline: 0,
    voice: 0,
    knowledge: 0,
  };
  for (const p of puzzles) counts[p.fakeType] += 1;
  return Object.entries(counts)
    .map(([type, n]) => `${type} ${n}`)
    .join(', ');
};

const main = (args: string[]): number => {
  const unknown = args.filter((a) => a !== '--full');
  if (unknown.length > 0) {
    console.error(
      `validate:puzzles: unknown option ${unknown.join(' ')}. The only option is --full (require every date ${FULL_START} to ${FULL_END}).`
    );
    return 2;
  }
  const full = args.includes('--full');

  let bank: unknown;
  try {
    bank = JSON.parse(
      readFileSync(new URL('../content/puzzles.json', import.meta.url), 'utf8')
    );
  } catch (err) {
    console.error(
      `content/puzzles.json: ${err instanceof Error ? err.message : String(err)}`
    );
    return 1;
  }

  const report = validateBank(bank, { full });
  for (const w of report.warnings) console.warn(`warning: ${w}`);

  if (report.errors.length > 0) {
    console.error(
      `validate:puzzles: ${report.errors.length} problem(s) in content/puzzles.json`
    );
    for (const e of report.errors) console.error(`  - ${e}`);
    return 1;
  }

  const dates = report.puzzles.map((p) => p.date).sort();
  const range =
    dates.length > 0
      ? `, ${dates[0]} to ${dates[dates.length - 1]}, no gaps`
      : '';
  console.log(`validate:puzzles: ${report.puzzles.length} puzzle(s)${range}`);
  if (report.puzzles.length > 0)
    console.log(`  fake types: ${typeCounts(report.puzzles)}`);
  const total = datesBetween(FULL_START, FULL_END).length;
  const covered = total - report.missingForFull.length;
  console.log(
    full
      ? `  --full: every date ${FULL_START} to ${FULL_END} has a puzzle`
      : `  ${covered} of ${total} dates ${FULL_START} to ${FULL_END} covered (--full requires all)`
  );
  return 0;
};

const isMain = (): boolean => {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return false;
  }
};

if (isMain()) process.exitCode = main(process.argv.slice(2));
