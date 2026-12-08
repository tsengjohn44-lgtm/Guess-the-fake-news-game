// Local stand-in for the server lane, built only with `vite build --mode mock`.
// It follows src/shared/api.md: same routes, same shapes, same error codes.
// Delete it (or keep it behind the mock mode) once the real routes are merged.
//
// URL switches, e.g. game.html?mock=reset:
//   ?mock=reset      start the round over (clears saved mock progress)
//   ?mock=loggedout  username null, guessing returns 401 not_logged_in
//   ?mock=nopuzzle   GET /api/puzzle returns no_puzzle
//   ?mock=error      the first GET /api/puzzle fails with 500 (then works, to test retry)
//   ?mock=lberror    the first GET /api/leaderboard and /api/stats fail with 500
//   ?mock=solo       nobody else has played today (empty leaderboard)
//   ?mock=slow       2.5 s latency, to see the loading state
//   ?mock=stall      12 s latency, to see the "still loading" hint
import { MAX_GUESSES, pointsFor, utcDate } from '../../shared/game';
import type {
  ErrorCode,
  ErrorResponse,
  GuessResponse,
  LeaderboardEntry,
  LeaderboardResponse,
  Outcome,
  PlayState,
  PlayStatus,
  PublicPuzzle,
  Puzzle,
  PuzzleResponse,
  StatsResponse,
} from '../../shared/types';
import type { RawResponse, Transport } from '../api';

export const mockPuzzle = (date: string): Puzzle => ({
  date,
  number: 1,
  title: 'The Group Project',
  cast: [
    {
      id: 'maya',
      name: 'Maya',
      avatar: '🦊',
      bio: 'Organizes everything',
      style: 'full sentences, lots of exclamation points',
    },
    {
      id: 'dev',
      name: 'Dev',
      avatar: '🐢',
      bio: 'Always late',
      style: 'all lowercase, no punctuation',
    },
    {
      id: 'sam',
      name: 'Sam',
      avatar: '🐙',
      bio: 'Lives on the group chat',
      style: 'emoji after every message',
    },
    {
      id: 'jo',
      name: 'Jo',
      avatar: '🐸',
      bio: 'Says the least, notices the most',
      style: 'one-word replies with a period',
    },
  ],
  messages: [
    {
      id: 'm1',
      from: 'maya',
      time: '9:41 PM',
      text: "We PRESENTED!! I'm so proud of us!!",
    },
    { id: 'm2', from: 'dev', time: '9:43 PM', text: 'wait that was today' },
    {
      id: 'm3',
      from: 'sam',
      time: '9:43 PM',
      text: 'dev you were literally there 💀',
    },
    { id: 'm4', from: 'jo', time: '9:44 PM', text: 'Barely.' },
    {
      id: 'm5',
      from: 'maya',
      time: '9:46 PM',
      text: 'Professor Kim said grades go up at 10 tonight!',
    },
    { id: 'm6', from: 'dev', time: '9:47 PM', text: 'i was there in spirit' },
    {
      id: 'm7',
      from: 'sam',
      time: '9:49 PM',
      text: 'ngl a B+ is honestly fine 🤷',
    },
    { id: 'm8', from: 'jo', time: '9:52 PM', text: 'Hm.' },
    {
      id: 'm9',
      from: 'dev',
      time: '9:58 PM',
      text: 'Dev left the chat',
      leftChat: true,
    },
    {
      id: 'm10',
      from: 'maya',
      time: '10:01 PM',
      text: 'GRADES ARE UP!! We got a B+!!',
    },
    { id: 'm11', from: 'sam', time: '10:02 PM', text: "LET'S GOOO 🎉" },
    { id: 'm12', from: 'jo', time: '10:03 PM', text: 'Nice.' },
  ],
  fakeId: 'm7',
  fakeType: 'knowledge',
  hints: [
    "Someone is very sure of something they couldn't know yet.",
    'Check what time the grades went up.',
  ],
  explanation:
    "Sam mentions the B+ at 9:49, but grades didn't go up until 10, when Maya posts them.",
});

export type KeyValueStore = {
  get: (key: string) => string | null;
  set: (key: string, value: string) => void;
  remove: (key: string) => void;
};

export type MockOptions = {
  store: KeyValueStore;
  puzzle: Puzzle | null;
  loggedIn: boolean;
  /** Fail the first GET /api/puzzle with a 500. */
  failFirstLoad: boolean;
  /** Fail the first GET /api/leaderboard and the first GET /api/stats with a 500. */
  failFirstBoards: boolean;
  /** Other players who finished today, for the leaderboard and stats. */
  others: readonly SamplePlayer[];
  now: () => number;
};

export type SamplePlayer = { username: string; score: number; solveMs: number };

export const MOCK_USERNAME = 'some_redditor';

export const SAMPLE_PLAYERS: readonly SamplePlayer[] = [
  { username: 'quick_eyes', score: 3, solveMs: 12_034 },
  { username: 'groupchat_detective', score: 3, solveMs: 19_870 },
  { username: 'not_a_bot_honest', score: 3, solveMs: 31_402 },
  { username: 'sherlock_homeslice', score: 3, solveMs: 44_918 },
  { username: 'typo_hunter', score: 2, solveMs: 27_551 },
  { username: 'lurker_9000', score: 2, solveMs: 52_003 },
  { username: 'ActuallyItsAJackdaw', score: 2, solveMs: 63_120 },
  { username: 'screenshot_receipts', score: 2, solveMs: 88_764 },
  { username: 'certified_overthinker', score: 1, solveMs: 71_245 },
  { username: 'mobile_formatting_sorry', score: 1, solveMs: 95_310 },
  { username: 'read_receipts_on', score: 1, solveMs: 140_882 },
  { username: 'trust_issues_42', score: 0, solveMs: 58_007 },
  { username: 'gullible_gary', score: 0, solveMs: 102_440 },
  { username: 'it_was_dev_all_along', score: 0, solveMs: 121_996 },
];

const OUTCOME_BY_SCORE: Record<number, Outcome> = {
  3: 'guess1',
  2: 'guess2',
  1: 'guess3',
  0: 'missed',
};

/** 3/2/1/0 points ↔ found on guess 1/2/3 / missed. */
const outcomeForScore = (score: number): Outcome =>
  OUTCOME_BY_SCORE[score] ?? 'missed';

type Saved = { guesses: string[]; startedAt: number; solveMs: number | null };

const isSaved = (v: unknown): v is Saved =>
  typeof v === 'object' &&
  v !== null &&
  'guesses' in v &&
  Array.isArray(v.guesses) &&
  v.guesses.every((g) => typeof g === 'string') &&
  'startedAt' in v &&
  typeof v.startedAt === 'number' &&
  'solveMs' in v &&
  (v.solveMs === null || typeof v.solveMs === 'number');

const STORE_PREFIX = 'spot-the-fake:mock:';
const STREAK_KEY = `${STORE_PREFIX}streak`;
const playKey = (date: string) => `${STORE_PREFIX}play:${date}`;

const errorBody = (code: ErrorCode, message: string): ErrorResponse => ({
  type: 'error',
  code,
  message,
});

// Built field by field, like the server must (api.md rule 2).
const toPublic = (p: Puzzle): PublicPuzzle => ({
  date: p.date,
  number: p.number,
  title: p.title,
  cast: p.cast.map((c) => ({
    id: c.id,
    name: c.name,
    avatar: c.avatar,
    bio: c.bio,
    style: c.style,
  })),
  messages: p.messages.map((m) => ({
    id: m.id,
    from: m.from,
    time: m.time,
    text: m.text,
    ...(m.leftChat === true ? { leftChat: true } : {}),
  })),
});

const statusOf = (p: Puzzle, guesses: readonly string[]): PlayStatus => {
  if (guesses.includes(p.fakeId)) return 'found';
  if (guesses.length >= MAX_GUESSES) return 'missed';
  return guesses.length === 0 ? 'new' : 'playing';
};

const toPlay = (p: Puzzle, saved: Saved): PlayState => {
  const status = statusOf(p, saved.guesses);
  const over = status === 'found' || status === 'missed';
  const wrong = saved.guesses.filter((g) => g !== p.fakeId).length;
  return {
    status,
    guesses: [...saved.guesses],
    guessesLeft: MAX_GUESSES - saved.guesses.length,
    hints: p.hints.slice(0, Math.min(wrong, p.hints.length)),
    score: over
      ? pointsFor(status === 'found' ? saved.guesses.length : null)
      : null,
    solveMs: over ? saved.solveMs : null,
    reveal: over
      ? { fakeId: p.fakeId, fakeType: p.fakeType, explanation: p.explanation }
      : null,
  };
};

export const createMockServer = (opts: MockOptions) => {
  let failedOnce = false;
  const failedBoards = { leaderboard: false, stats: false };

  const load = (date: string): Saved | null => {
    const raw = opts.store.get(playKey(date));
    if (raw === null) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isSaved(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };

  const save = (date: string, saved: Saved) =>
    opts.store.set(playKey(date), JSON.stringify(saved));

  const streak = (): number => {
    const n = Number(opts.store.get(STREAK_KEY) ?? '3');
    return Number.isFinite(n) ? n : 0;
  };

  const getPuzzle = (): RawResponse => {
    if (opts.failFirstLoad && !failedOnce) {
      failedOnce = true;
      return {
        status: 500,
        body: errorBody('server_error', 'Mock: the server tripped. Try again.'),
      };
    }
    const p = opts.puzzle;
    if (p === null) {
      return {
        status: 200,
        body: { type: 'no_puzzle', message: 'New puzzle tomorrow!' },
      };
    }
    const fresh: Saved = { guesses: [], startedAt: opts.now(), solveMs: null };
    let saved = fresh;
    if (opts.loggedIn) {
      const existing = load(p.date);
      if (existing === null) save(p.date, fresh);
      else saved = existing;
    }
    const body: PuzzleResponse = {
      type: 'puzzle',
      puzzle: toPublic(p),
      play: toPlay(p, saved),
      username: opts.loggedIn ? MOCK_USERNAME : null,
      streak: opts.loggedIn ? streak() : 0,
    };
    return { status: 200, body };
  };

  const parseMessageId = (rawBody: unknown): string | null => {
    if (typeof rawBody !== 'string') return null;
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        'messageId' in parsed &&
        typeof parsed.messageId === 'string'
      ) {
        return parsed.messageId;
      }
      return null;
    } catch {
      return null;
    }
  };

  const guess = (rawBody: unknown): RawResponse => {
    if (!opts.loggedIn) {
      return {
        status: 401,
        body: errorBody('not_logged_in', 'Log in to play.'),
      };
    }
    const p = opts.puzzle;
    if (p === null) {
      return { status: 404, body: errorBody('no_puzzle', 'No puzzle today.') };
    }
    const messageId = parseMessageId(rawBody);
    if (messageId === null) {
      return {
        status: 400,
        body: errorBody('bad_request', 'Send { messageId }.'),
      };
    }
    const saved = load(p.date) ?? {
      guesses: [],
      startedAt: opts.now(),
      solveMs: null,
    };
    const before = statusOf(p, saved.guesses);
    if (before === 'found' || before === 'missed') {
      return {
        status: 409,
        body: errorBody('round_over', 'This round is over.'),
      };
    }
    const target = p.messages.find((m) => m.id === messageId);
    if (target === undefined || target.leftChat === true) {
      return {
        status: 400,
        body: errorBody('invalid_message', "That message can't be accused."),
      };
    }
    if (saved.guesses.includes(messageId)) {
      return {
        status: 400,
        body: errorBody('already_guessed', 'You already accused that one.'),
      };
    }

    const guesses = [...saved.guesses, messageId];
    const after = statusOf(p, guesses);
    const over = after === 'found' || after === 'missed';
    const next: Saved = {
      guesses,
      startedAt: saved.startedAt,
      solveMs: over ? opts.now() - saved.startedAt : null,
    };
    let currentStreak = streak();
    if (over) {
      currentStreak += 1;
      opts.store.set(STREAK_KEY, String(currentStreak));
    }
    save(p.date, next);

    const play = toPlay(p, next);
    const correct = messageId === p.fakeId;
    const hint =
      !correct && !over ? play.hints[play.hints.length - 1] : undefined;
    const body: GuessResponse = {
      type: 'guess',
      correct,
      guessesLeft: play.guessesLeft,
      ...(hint !== undefined ? { hint } : {}),
      ...(play.reveal !== null ? { reveal: play.reveal } : {}),
      play,
      streak: currentStreak,
    };
    return { status: 200, body };
  };

  /** Everyone who finished, best first: higher score, then faster time. */
  const ranked = (p: Puzzle) => {
    const rows = opts.others.map((o) => ({ ...o, isMe: false }));
    const saved = opts.loggedIn ? load(p.date) : null;
    if (saved !== null) {
      const play = toPlay(p, saved);
      if (play.score !== null && play.solveMs !== null) {
        rows.push({
          username: MOCK_USERNAME,
          score: play.score,
          solveMs: play.solveMs,
          isMe: true,
        });
      }
    }
    rows.sort((a, b) => b.score - a.score || a.solveMs - b.solveMs);
    return rows.map((r, i) => ({ ...r, rank: i + 1 }));
  };

  const entry = (r: ReturnType<typeof ranked>[number]): LeaderboardEntry => ({
    rank: r.rank,
    username: r.username,
    score: r.score,
    solveMs: r.solveMs,
  });

  const leaderboard = (): RawResponse => {
    if (opts.failFirstBoards && !failedBoards.leaderboard) {
      failedBoards.leaderboard = true;
      return {
        status: 500,
        body: errorBody('server_error', 'Mock: leaderboard tripped.'),
      };
    }
    const p = opts.puzzle;
    if (p === null) {
      return {
        status: 404,
        body: errorBody('no_puzzle', 'No puzzle for this date.'),
      };
    }
    const rows = ranked(p);
    const me = rows.find((r) => r.isMe);
    const body: LeaderboardResponse = {
      type: 'leaderboard',
      date: p.date,
      top: rows.slice(0, 10).map(entry),
      me: me === undefined ? null : entry(me),
      totalPlayers: rows.length,
    };
    return { status: 200, body };
  };

  const stats = (): RawResponse => {
    if (opts.failFirstBoards && !failedBoards.stats) {
      failedBoards.stats = true;
      return {
        status: 500,
        body: errorBody('server_error', 'Mock: stats tripped.'),
      };
    }
    const p = opts.puzzle;
    if (p === null) {
      return {
        status: 404,
        body: errorBody('no_puzzle', 'No puzzle for this date.'),
      };
    }
    const rows = ranked(p);
    const counts: Record<Outcome, number> = {
      guess1: 0,
      guess2: 0,
      guess3: 0,
      missed: 0,
    };
    for (const r of rows) counts[outcomeForScore(r.score)] += 1;
    const total = rows.length;
    const pct = (n: number) =>
      total === 0 ? 0 : Math.round((n * 100) / total);
    const body: StatsResponse = {
      type: 'stats',
      date: p.date,
      totalPlayers: total,
      counts,
      percents: {
        guess1: pct(counts.guess1),
        guess2: pct(counts.guess2),
        guess3: pct(counts.guess3),
        missed: pct(counts.missed),
      },
    };
    return { status: 200, body };
  };

  const handle = (path: string, init: RequestInit): RawResponse => {
    const method = (init.method ?? 'GET').toUpperCase();
    if (method === 'GET' && path === '/api/puzzle') return getPuzzle();
    if (method === 'POST' && path === '/api/guess') return guess(init.body);
    if (method === 'GET' && path === '/api/leaderboard') return leaderboard();
    if (method === 'GET' && path === '/api/stats') return stats();
    return {
      status: 404,
      body: errorBody('bad_request', `Mock has no route ${method} ${path}.`),
    };
  };

  return { handle };
};

/* ---------- Browser wiring ---------- */

export const memoryStore = (): KeyValueStore => {
  const map = new Map<string, string>();
  return {
    get: (k) => map.get(k) ?? null,
    set: (k, v) => {
      map.set(k, v);
    },
    remove: (k) => {
      map.delete(k);
    },
  };
};

const browserStore = (): KeyValueStore => {
  try {
    const ls = window.localStorage;
    ls.getItem(STREAK_KEY);
    return {
      get: (k) => ls.getItem(k),
      set: (k, v) => ls.setItem(k, v),
      remove: (k) => ls.removeItem(k),
    };
  } catch {
    return memoryStore();
  }
};

const scenario = (): string | null =>
  new URLSearchParams(window.location.search).get('mock');

let server: ReturnType<typeof createMockServer> | null = null;

const getServer = () => {
  if (server !== null) return server;
  const s = scenario();
  const store = browserStore();
  const date = utcDate();
  if (s === 'reset') {
    store.remove(playKey(date));
    store.remove(STREAK_KEY);
  }
  server = createMockServer({
    store,
    puzzle: s === 'nopuzzle' ? null : mockPuzzle(date),
    loggedIn: s !== 'loggedout',
    failFirstLoad: s === 'error',
    failFirstBoards: s === 'lberror',
    others: s === 'solo' ? [] : SAMPLE_PLAYERS,
    now: () => Date.now(),
  });
  return server;
};

export const mockTransport: Transport = async (path, init) => {
  const s = scenario();
  const delay = s === 'stall' ? 12_000 : s === 'slow' ? 2500 : 300;
  await new Promise((resolve) => setTimeout(resolve, delay));
  const raw = getServer().handle(path, init);
  // Round-trip through JSON, like a real response.
  const body: unknown = JSON.parse(JSON.stringify(raw.body));
  return { status: raw.status, body };
};
