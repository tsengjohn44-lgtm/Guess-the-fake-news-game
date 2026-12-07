# API contract

Owned by the central terminal. Types are in `src/shared/types.ts` and helpers in `src/shared/game.ts`.
Lanes don't edit `src/shared`. If you need a change, put it in your handoff's `NEEDS` line.

## Rules every lane follows

1. **The answer never reaches the client early.** `fakeId`, `fakeType` and `explanation` are sent only inside `reveal`, and only after the round is over. Hints are sent one at a time, when a wrong guess unlocks them.
2. **Build `PublicPuzzle` field by field.** Map `cast` and `messages` field by field too. Never spread a `Puzzle` or a raw JSON object, because any extra field in `content/puzzles.json` would leak.
3. **Which puzzle a post shows.** A daily post is created with `postData: { date: "YYYY-MM-DD" }`. The server reads `context.postData.date`. If it's missing (for example, a post made with the template's "Create a new post" menu item), the server uses today's UTC date (`utcDate()` in `game.ts`). Old posts keep showing their own puzzle, so comments stay on topic.
4. **One scored play per user per date.** Play state lives in Redis, so a refresh restores it. Playing an older post still counts on that date's leaderboard.
5. **Timer.** `startedAt` is saved the first time a logged-in user loads `GET /api/puzzle` for that date. `solveMs` is the time from then to the guess that ends the round. The splash (feed) view must not call `GET /api/puzzle`.
6. **Logged out.** `GET /api/puzzle` still returns the chat, with `username: null` and a fresh, unsaved `play`. `POST /api/guess` returns `401 not_logged_in`.
7. **System lines.** A message with `leftChat: true` can't be accused. The UI doesn't make it tappable, and the server rejects it with `invalid_message`.
8. **Streak.** The number of days in a row the user finished a puzzle (found or missed), counted by puzzle date. Finishing date D right after D-1 adds 1. Finishing an older date changes nothing. Any other gap resets the streak to 1. `GET /api/puzzle` reports 0 if the last finished date is before yesterday (UTC). Jonathan can change this rule.
9. **Score.** `pointsFor(guessNumber)` in `game.ts` gives 3/2/1 for finding the fake on guess 1/2/3 and 0 for a miss. Leaderboard order: higher score, then lower `solveMs`.

## Routes

Every route returns JSON. On failure it returns `ErrorResponse` with a 4xx or 5xx status:

```json
{ "type": "error", "code": "not_logged_in", "message": "Log in to play." }
```

| Code | Status | When |
|---|---|---|
| `not_logged_in` | 401 | guessing while logged out |
| `no_puzzle` | 404 | leaderboard or stats for a date with no puzzle |
| `invalid_message` | 400 | `messageId` isn't in the puzzle, or is a `leftChat` line |
| `already_guessed` | 400 | that message was already accused this round |
| `round_over` | 409 | guessing after the round ended |
| `bad_request` | 400 | missing or malformed body |
| `server_error` | 500 | anything else (log it on the server) |

### GET /api/puzzle

Today's puzzle without server-only fields, plus this user's saved play state.

Response, mid-round after one wrong guess:

```json
{
  "type": "puzzle",
  "puzzle": {
    "date": "2026-12-05",
    "number": 1,
    "title": "The Group Project",
    "cast": [
      { "id": "maya", "name": "Maya", "avatar": "🦊", "bio": "Organizes everything", "style": "full sentences, lots of exclamation points" },
      { "id": "dev", "name": "Dev", "avatar": "🐢", "bio": "Always late", "style": "all lowercase, no punctuation" },
      { "id": "sam", "name": "Sam", "avatar": "🐙", "bio": "Lives on the group chat", "style": "emoji after every message" }
    ],
    "messages": [
      { "id": "m1", "from": "maya", "time": "9:41 PM", "text": "Slides are due Friday!!" },
      { "id": "m2", "from": "dev", "time": "9:43 PM", "text": "wait which slides" },
      { "id": "m9", "from": "dev", "time": "9:58 PM", "text": "Dev left the chat", "leftChat": true }
    ]
  },
  "play": {
    "status": "playing",
    "guesses": ["m2"],
    "guessesLeft": 2,
    "hints": ["Someone is very sure of something they couldn't know yet."],
    "score": null,
    "solveMs": null,
    "reveal": null
  },
  "username": "some_redditor",
  "streak": 3
}
```

The bank has no puzzle for this date (status 200, not an error):

```json
{ "type": "no_puzzle", "message": "New puzzle tomorrow!" }
```

### POST /api/guess

Request:

```json
{ "messageId": "m5" }
```

Wrong guess 1 (unlocks hint 1):

```json
{
  "type": "guess",
  "correct": false,
  "guessesLeft": 2,
  "hint": "Someone is very sure of something they couldn't know yet.",
  "play": { "status": "playing", "guesses": ["m5"], "guessesLeft": 2, "hints": ["Someone is very sure of something they couldn't know yet."], "score": null, "solveMs": null, "reveal": null },
  "streak": 3
}
```

Correct on guess 2 (round over, so `reveal` is included):

```json
{
  "type": "guess",
  "correct": true,
  "guessesLeft": 1,
  "reveal": { "fakeId": "m7", "fakeType": "knowledge", "explanation": "Sam mentions the grade before Maya posts it." },
  "play": {
    "status": "found",
    "guesses": ["m5", "m7"],
    "guessesLeft": 1,
    "hints": ["Someone is very sure of something they couldn't know yet."],
    "score": 2,
    "solveMs": 48210,
    "reveal": { "fakeId": "m7", "fakeType": "knowledge", "explanation": "Sam mentions the grade before Maya posts it." }
  },
  "streak": 4
}
```

Wrong guess 3: `correct: false`, `guessesLeft: 0`, no `hint`, `reveal` included, `play.status: "missed"`, `play.score: 0`.

### GET /api/leaderboard

The top 10 for this post's date, plus the viewer's own rank.

```json
{
  "type": "leaderboard",
  "date": "2026-12-05",
  "top": [
    { "rank": 1, "username": "quick_eyes", "score": 3, "solveMs": 12034 },
    { "rank": 2, "username": "some_redditor", "score": 2, "solveMs": 48210 }
  ],
  "me": { "rank": 2, "username": "some_redditor", "score": 2, "solveMs": 48210 },
  "totalPlayers": 57
}
```

### GET /api/stats

How players did on this post's date. These numbers give nothing away, but the UI shows them after the round.

```json
{
  "type": "stats",
  "date": "2026-12-05",
  "totalPlayers": 57,
  "counts": { "guess1": 20, "guess2": 18, "guess3": 9, "missed": 10 },
  "percents": { "guess1": 35, "guess2": 32, "guess3": 16, "missed": 18 }
}
```

## Internal endpoints (server lane builds them, central adds them to devvit.json)

| Endpoint | Milestone | What |
|---|---|---|
| `/internal/scheduler/daily-post` | M3 | Cron task `daily-post`, `"0 * * * *"` (hourly). Creates today's post with `postData: { date }`. Runs after the first are no-ops, and they retry if the 00:00 UTC run failed. |
| `/internal/menu/post-today` | M3 | Mod menu item "Post today's puzzle". Same as above, by hand. |

Both paths check the `posted:{date}` guard first and refuse to post a date twice. The `devvit.json` shape, confirmed from the config schema, is `"scheduler": { "tasks": { "daily-post": { "endpoint": "...", "cron": "0 * * * *" } } }`.

## Redis keys (server lane, all access in `src/server/storage.ts`)

| Key | Holds |
|---|---|
| `play:{date}:{userId}` | guesses, finished flag, score, `startedAt`, `solveMs` |
| `lb:{date}` | sorted set: higher score first, then faster time |
| `streak:{userId}` | current streak and last finished date |
| `stats:{date}` | hash of counts by `Outcome` |
| `posted:{date}` | guard so a date is only posted once |

## UI mock

Until the server lane is merged, the UI lane mocks these routes with the exact shapes above. Keep the mock in `src/client` and delete it, or put it behind a dev-only switch, once the real routes are merged.
