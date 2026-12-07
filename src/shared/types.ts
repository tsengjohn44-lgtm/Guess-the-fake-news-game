// The contract between client and server. Owned by the central terminal.
// Lanes never edit src/shared. Ask central for changes (BUILD.md section 3A).
// Routes, examples and rules: src/shared/api.md.

/* ---------- Puzzle data (content/puzzles.json) ---------- */

export type FakeType = 'contradiction' | 'timeline' | 'voice' | 'knowledge';

export type Character = {
  /** Lowercase id used in Message.from, e.g. "maya". */
  id: string;
  /** Display name, e.g. "Maya". */
  name: string;
  /** A single emoji. */
  avatar: string;
  /** One line: who they are. */
  bio: string;
  /** How they text, e.g. "all lowercase, never uses punctuation". */
  style: string;
};

export type Message = {
  /** "m1", "m2", ... */
  id: string;
  /** Character.id of the sender. */
  from: string;
  /** Display only, e.g. "9:41 PM". */
  time: string;
  text: string;
  /** System line such as "Dev left the chat". It can't be accused. */
  leftChat?: boolean;
};

export type Puzzle = {
  /** UTC date the puzzle is live, "YYYY-MM-DD". */
  date: string;
  /** Puzzle number, shown in the share text. */
  number: number;
  /** e.g. "The Group Project". */
  title: string;
  /** 3 to 5 characters. */
  cast: Character[];
  /** 10 to 14 messages. */
  messages: Message[];
  /** Server only. Id of the fake message. */
  fakeId: string;
  /** Server only. */
  fakeType: FakeType;
  /** Server only. Hint 1 is vaguer than hint 2. */
  hints: [string, string];
  /** Server only. One or two sentences shown at the reveal. */
  explanation: string;
};

/**
 * The only puzzle fields the client may receive.
 * Build it field by field (and each message field by field). Never spread a Puzzle.
 */
export type PublicPuzzle = Pick<
  Puzzle,
  'date' | 'number' | 'title' | 'cast' | 'messages'
>;

/* ---------- Play state ---------- */

/** new: nothing guessed yet. playing: 1 or 2 wrong guesses. found / missed: round over. */
export type PlayStatus = 'new' | 'playing' | 'found' | 'missed';

/** Sent only once the round is over. */
export type Reveal = {
  fakeId: string;
  fakeType: FakeType;
  explanation: string;
};

/** This user's progress on this puzzle, as saved on the server. */
export type PlayState = {
  status: PlayStatus;
  /** Message ids the user accused, in order. When status is 'found', the last one is the fake. */
  guesses: string[];
  /** 3, 2, 1 or 0. */
  guessesLeft: number;
  /** Hints unlocked so far: 0, 1 or 2 of them, in order. */
  hints: string[];
  /** 3, 2, 1 or 0 once the round is over, otherwise null. */
  score: number | null;
  /** Milliseconds from first opening this puzzle to finishing it. Null until the round is over. */
  solveMs: number | null;
  /** Null until the round is over. */
  reveal: Reveal | null;
};

/* ---------- API (all JSON) ---------- */

export type ErrorCode =
  | 'not_logged_in'
  | 'no_puzzle'
  | 'invalid_message'
  | 'already_guessed'
  | 'round_over'
  | 'bad_request'
  | 'server_error';

/** Any route can return this with a 4xx or 5xx status. */
export type ErrorResponse = {
  type: 'error';
  code: ErrorCode;
  message: string;
};

/** GET /api/puzzle */
export type PuzzleResponse =
  | {
      type: 'puzzle';
      puzzle: PublicPuzzle;
      /** Always present. For a logged-out viewer it is a fresh, unsaved 'new' state. */
      play: PlayState;
      /** Null when logged out: the chat still shows, but guessing returns not_logged_in. */
      username: string | null;
      /** Current streak in days (0 when logged out). */
      streak: number;
    }
  | {
      /** The bank has no puzzle for this date. Show "New puzzle tomorrow", not an error. */
      type: 'no_puzzle';
      message: string;
    };

/** POST /api/guess body. */
export type GuessRequest = {
  messageId: string;
};

/** POST /api/guess */
export type GuessResponse = {
  type: 'guess';
  correct: boolean;
  guessesLeft: number;
  /** The hint this wrong guess unlocked (wrong guesses 1 and 2 only). */
  hint?: string;
  /** Present only when this guess ended the round. */
  reveal?: Reveal;
  /** Full state after this guess. The client can replace its state with it. */
  play: PlayState;
  /** Streak after this guess (updated when the round ends). */
  streak: number;
};

export type LeaderboardEntry = {
  /** 1-based. */
  rank: number;
  username: string;
  score: number;
  solveMs: number;
};

/** GET /api/leaderboard */
export type LeaderboardResponse = {
  type: 'leaderboard';
  date: string;
  /** Up to 10, best first: higher score, then faster solveMs. */
  top: LeaderboardEntry[];
  /** The viewer's own entry, or null if they haven't finished or are logged out. */
  me: LeaderboardEntry | null;
  totalPlayers: number;
};

/** guess1/2/3: found it on that guess. missed: used all 3 guesses. */
export type Outcome = 'guess1' | 'guess2' | 'guess3' | 'missed';

/** GET /api/stats */
export type StatsResponse = {
  type: 'stats';
  date: string;
  /** Players who finished the round. */
  totalPlayers: number;
  counts: Record<Outcome, number>;
  /** Whole numbers, 0 to 100. All zeros when totalPlayers is 0. */
  percents: Record<Outcome, number>;
};
