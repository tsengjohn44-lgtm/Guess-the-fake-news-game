# BUILD.md: Spot the Fake (working title)

Build plan for Claude Code. Read this whole file before writing any code.

## 1. What we're building

A **Devvit Web daily game** for Reddit's *Game of the Day* hackathon on Devpost.

Every day a new Reddit post shows a short, funny **group chat** (10–14 messages between 3–5 fictional friends). **Exactly one message is fake.** The fake can be proven from the chat itself. The player taps the message they think is fake. They get **3 guesses**. Each wrong guess unlocks a hint. When the round ends, the game shows the answer and why it was fake, the player's result, their streak and today's leaderboard.

Puzzles are written in English for Reddit's audience.

## 2. Hackathon requirements (hard constraints)

- Built on **Devvit Web**, and it must be a **daily game**.
- A **demo post** in a **public test subreddit with fewer than 200 members**.
- A **README.md** in the repo.
- An **app listing link** in the Devpost submission. It comes from the developer portal after upload. **Do NOT publish the app.**
- A video is optional and must be **under 1 minute**. The repo link is optional.
- Real deadline: **Tue Dec 8, 9:00 PM ET**. Jonathan has a chem quiz that night, so the target is **Mon Dec 7, 5:00 PM ET**.
- Judging runs Dec 9–16, so the daily puzzles must keep working through at least **Dec 18**.
- Entries to avoid: trivia, clones of existing games, space shooters, simple platformers, collaborative storytelling.

### Judging (25% each) and how this game scores

| Criterion | What earns it here |
|---|---|
| Delightful UX | Feels like a real phone group chat: bubbles, avatars, a typing indicator, a satisfying reveal animation. Mobile-first. |
| Polish | No broken states. Loading and error states. Works at 375px wide. Fast. |
| Reddit-y | Share-your-result comment, daily leaderboard, streaks, "what % found it" stats, and comments as the spoiler discussion. |
| Daily Content | A new puzzle every day from a validated puzzle bank and an automatic daily post. Stretch: community-submitted chats. |

## 3. Ground rules for Claude Code

1. **Start from the official Devvit Web template** that the Devvit CLI creates. Don't hand-roll the project.
2. **Don't invent Devvit APIs.** Before using any Devvit feature (server routes, Redis, creating posts, scheduler jobs, menu actions, forms, posting comments, getting the current user), find how the template does it. Otherwise read the type definitions in `node_modules/@devvit/*`. If you still can't confirm an API, stop and ask Jonathan to check the docs. Don't guess.
3. **The answer never reaches the client.** The client gets the puzzle without `fakeId`, `explanation` or hints. All guess checking happens on the server.
4. **No external network calls at runtime.** No LLM API calls from the app. All puzzle content is authored data in the repo.
5. **TypeScript strict mode.** Shared types live in one file used by both client and server.
6. **Mobile first.** Most Reddit players are on phones. Check every screen at 375px wide.
7. **Small commits**, one per finished step. Each commit message says what now works.
8. At the end of each milestone, run the app in the playtest subreddit and confirm the milestone's "done when" line before moving on.

## 3A. Parallel build: 1 central terminal + 3 worker terminals

The work runs in four Claude Code sessions at once. The **central terminal** owns the plan, the shared contract and merging. Each of the **3 worker terminals** owns one lane, in its own git worktree and branch, and never edits another lane's files. Quality comes from three things: a fixed contract, strict file ownership, and checks that every lane runs before it hands work back.

### Setup (central terminal, once, before any worker starts)

1. Create the project from the Devvit Web template, `git init`, and make the first commit.
2. Write `src/shared/types.ts` (the types in section 4 and the API request/response types in section 6). Also write `src/shared/api.md`, which lists every route with an example request and response. **This is the contract.** Commit it on `main`.
3. Add these scripts to `package.json`: `typecheck`, `lint`, `test`, `validate:puzzles`, and `check`, which runs all four.
4. Create the three worktrees from `main`:
   ```bash
   git worktree add ../spot-ui     -b lane/ui
   git worktree add ../spot-server -b lane/server
   git worktree add ../spot-content -b lane/content
   ```
5. Open one terminal per worktree, start Claude Code in each, and paste that lane's kickoff line (below).

### Lanes and file ownership

| Terminal | Worktree / branch | Owns (may edit) | Must not touch |
|---|---|---|---|
| **Central** | main repo / `main` | `src/shared/*`, `package.json`, Devvit config, build config, merges, uploads, playtests | lane files, except while fixing a merge |
| **1. UI** | `../spot-ui` / `lane/ui` | `src/client/**`, client styles and assets | server, content, shared |
| **2. Server** | `../spot-server` / `lane/server` | `src/server/**`, server tests | client, content, shared |
| **3. Content** | `../spot-content` / `lane/content` | `content/**`, `scripts/validate-puzzles.ts`, `README.md`, test fixtures | client, server, shared |

If a worker needs the contract to change (a new field, a new route), it **stops and asks central**. It doesn't edit `src/shared` itself. Central updates the contract on `main`, and every lane runs `git merge main` to pick it up.

### Worker rules (every lane)

- Build against the contract in `src/shared` only. Until the server lane is merged, the UI lane uses a local mock that returns the exact API shapes from `api.md`.
- **Only central runs uploads and playtests in the test subreddit**, so four sessions never fight over the same app. Workers test with `npm run check` and with mocks or unit tests.
- Before handing back, run `npm run check`. It must pass with no type errors and no lint errors.
- Commit in small steps on your own branch. When the lane's part of a milestone is done, send central this handoff note:
  ```
  LANE: ui | server | content
  DONE: what now works
  FILES: list of changed files
  CHECK: npm run check passed (yes/no)
  NEEDS: contract changes or questions, or "none"
  ```
- Don't refactor outside your lane, even if you spot something. Put it in `NEEDS`.

### Central's loop (each milestone)

1. Give each lane its milestone tasks from the table below.
2. While the lanes work, review each handoff's diff, merging in this order: **content → server → ui**. Run `npm run check` on `main` after each merge.
3. After all three are merged, upload and playtest in the test subreddit, and check the milestone's "done when" line.
4. If a bug spans lanes, central decides which lane fixes it and sends a short task. Two lanes never fix the same bug.
5. Every lane runs `git merge main` before starting the next milestone.

### Lane tasks per milestone

| Milestone | Central | 1. UI | 2. Server | 3. Content |
|---|---|---|---|---|
| **M1** Wed 6–8 PM | template, contract, worktrees; merge and playtest | ChatView, CastBar, GuessBar, HintBanner, basic reveal against the mock | `GET /api/puzzle` returns one hardcoded puzzle with server-only fields stripped; `POST /api/guess` stub | first 3 puzzles in `puzzles.json`; validator script |
| **M2** Sat 7–10 PM | merge, playtest, check that the answer isn't in the network tab | call the real API; save and restore play state; ResultScreen with score | real guess checking, Redis play state, one scored play per day, hints | puzzles up to 7 total; validator covers every rule in section 5 |
| **M3** Sun 2–6 PM | daily post check, friend playtest, triage the bugs it finds | leaderboard and stats screens, share text, typing indicator, reveal animation, loading and error states, 375px pass | daily post job + mod menu fallback, leaderboard, streaks, stats | fill the bank to Dec 20; README |
| **M4** Mon 3–5 PM | final upload (not published), demo post, video, Devpost | polish fixes from the playtest | fixes from the playtest | README screenshots, Devpost text draft |

### Kickoff lines (paste one into each worker terminal)

- **UI:** "You are the UI lane. Read BUILD.md, especially 3A. You own src/client only. Build against src/shared/types.ts and api.md, with a mock until the server is merged. Start your M1 tasks, run npm run check, then send the handoff note."
- **Server:** "You are the Server lane. Read BUILD.md, especially 3A. You own src/server only. Never send fakeId, hints or explanation before the round ends. Start your M1 tasks, run npm run check, then send the handoff note."
- **Content:** "You are the Content lane. Read BUILD.md, especially 3A and section 8. You own content/, scripts/validate-puzzles.ts and README.md. Draft puzzles for Jonathan to edit; don't mark any final until he does. Start your M1 tasks, run npm run check, then send the handoff note."

## 4. Game rules (exact)

### Puzzle data

```ts
type FakeType = "contradiction" | "timeline" | "voice" | "knowledge";

interface Character {
  id: string;          // "maya"
  name: string;        // "Maya"
  avatar: string;      // a single emoji
  bio: string;         // one line: who they are
  style: string;       // how they text, e.g. "all lowercase, never uses punctuation"
}

interface Message {
  id: string;          // "m1", "m2", ...
  from: string;        // Character.id
  time: string;        // "9:41 PM" (display only)
  text: string;
  leftChat?: boolean;  // system line like "Dev left the chat"
}

interface Puzzle {
  date: string;        // "2026-12-05" (UTC date the puzzle is live)
  number: number;      // puzzle #, shown in the share text
  title: string;       // "The Group Project"
  cast: Character[];   // 3–5
  messages: Message[]; // 10–14
  fakeId: string;      // id of the fake message (server only)
  fakeType: FakeType;  // server only
  hints: [string, string]; // server only; hint 1 is vaguer than hint 2
  explanation: string; // server only; one or two sentences shown at the reveal
}
```

### What makes a message fake

The fake has to be **provable from the chat itself**, never a random guess. Every puzzle uses one of these four types:

1. **Contradiction:** it conflicts with a fact stated earlier. ("I've never been to Boston" after they talked about their Boston trip.)
2. **Timeline:** it's impossible in time. It replies to something nobody has said yet, or it's sent by someone after they left the chat.
3. **Voice:** it breaks the sender's texting style from their bio and other messages. The all-lowercase friend suddenly writes perfect, punctuated sentences.
4. **Knowledge:** the sender knows something they couldn't know yet.

### Play

- The player taps a message bubble to accuse it, then confirms.
- **3 guesses** at most.
  - Wrong guess 1: show hint 1 and mark that bubble as cleared.
  - Wrong guess 2: show hint 2.
  - Wrong guess 3: reveal the answer.
- **Score:** found on guess 1 = 3 points, guess 2 = 2, guess 3 = 1, not found = 0. Ties are broken by time to solve.
- **One scored play per user per day.** Play state is saved on the server, so a refresh doesn't reset it.
- After the round: a reveal animation highlights the fake, shows the explanation, the player's result, their streak and today's leaderboard.

### Share text (spoiler-free)

```
Spot the Fake #12 🕵️
❌✅  found it on guess 2
🔥 streak: 4
```

## 5. Daily content

- **Puzzle bank:** `content/puzzles.json`, one entry per UTC date.
- **Validator:** `npm run validate:puzzles`. It fails the build if any of these are true:
  - a field is missing, or `fakeId` doesn't match a message;
  - a date is repeated, or there are gaps between the dates in the bank. `npm run validate:puzzles -- --full` also requires every date from Dec 7 to Dec 20 (run it before submission);
  - the cast isn't 3–5 characters, or there aren't 10–14 messages;
  - a message's `from` isn't in the cast;
  - a hint or the explanation is empty.
- **Coverage:** at least **14 puzzles (Dec 7–Dec 20)** before submission. Judging runs Dec 9–16, so this leaves a little room after it.
- **Daily post:** a scheduled job creates that day's puzzle post once a day at 00:00 UTC. Verify the scheduler API in the template or types first.
  - Fallback: a **moderator menu action**, "Post today's puzzle", that does the same by hand.
  - Either path must refuse to post the same date twice.
- **If the bank runs out:** show a friendly "New puzzle tomorrow" screen, never a crash.
- **Stretch (only if milestones 1–3 are done):** "Submit a chat". Players fill in a form with a cast, messages, which one is fake and why. Submissions go to a pending list that moderators approve from a menu action. Approved chats join the queue after the bank. This keeps daily content going and makes it more Reddit-y.

## 6. Architecture

```
src/
  shared/types.ts          Puzzle, Character, Message, API request/response types
  server/
    puzzles.ts             load bank, pick by date, strip server-only fields
    routes.ts              API below
    storage.ts             all Redis reads/writes in one place
    daily.ts               scheduled job + mod menu "Post today's puzzle"
  client/
    App.tsx                screen state: loading → playing → result
    ChatView.tsx           phone-style chat, bubbles, avatars, typing indicator
    CastBar.tsx            character chips; tap to see bio + texting style
    GuessBar.tsx           guesses left, confirm button
    HintBanner.tsx
    ResultScreen.tsx       reveal, explanation, score, streak, share, leaderboard
content/puzzles.json
scripts/validate-puzzles.ts
```

Follow the template's real folder layout where it differs. Keep this split of responsibilities.

### API (server)

| Route | Returns |
|---|---|
| `GET /api/puzzle` | today's puzzle without `fakeId`, `fakeType`, `hints`, `explanation`, plus this user's saved play state |
| `POST /api/guess` `{ messageId }` | `{ correct, guessesLeft, hint?, reveal? }`; `reveal` holds `fakeId` + `explanation` only when the round is over |
| `GET /api/leaderboard` | today's top 10 and the user's own rank |
| `GET /api/stats` | % of players who found it on guess 1 / 2 / 3 / never |

### Redis keys

- `play:{date}:{userId}`: guesses made, finished flag, score, start time
- `lb:{date}`: sorted set, score then faster time
- `streak:{userId}`: current streak and last date played
- `stats:{date}`: hash of counts by outcome
- `posted:{date}`: guard so a date is only posted once

## 7. Milestones (times are Jonathan's planned blocks, ET)

**M1: Wed Dec 2, 6–8 PM. Core loop.**
Template created and uploaded to the test subreddit. One hardcoded puzzle. Chat renders like a phone group chat. Tap to accuse, 3 guesses, hints and reveal can happen on the client for now. The server lane's stub routes are merged but don't have to be wired in yet.
*Done when:* Jonathan can play one full round on his phone in the test subreddit.

**M2: Sat Dec 5, 7–10 PM. Make it real.**
Move answer checking to the server (rule 3). Save play state in Redis, one scored play per day. Puzzle bank, validator and 3 real puzzles. Result screen with score.
*Done when:* refreshing mid-round keeps progress, the answer isn't visible in the browser's network tab, and the validator passes.

**M3: Sun Dec 6, 2–6 PM. Reddit-y and polish.**
Daily post (scheduler plus mod menu fallback), leaderboard, streaks, stats, share text (or a share comment, if the API allows posting a comment as the user). Typing indicator and reveal animation. Loading and error states. Playtest with 2 friends. README. Fill the bank to Dec 20.
*Done when:* tomorrow's post would be created automatically, and two friends played without help.

**M4: Mon Dec 7, 3–5 PM. Ship.**
Final upload (**not published**), demo post in the public test subreddit, screenshots, a video under 60 seconds, Devpost form submitted.

**Cut list if behind (cut from the top):** community submissions → stats percentages → share-as-comment (fall back to copy text) → typing indicator → animations.

## 8. Puzzle writing guide

Jonathan owns the jokes. Claude Code may draft puzzles, but Jonathan edits every one before it goes in the bank.

- PG-13, funny, no real people, no politics.
- The first 3–4 messages plant the fact or the voice that the fake will break.
- Give each character a texting style you can see (emoji-heavy, all caps, one-word replies, overly formal), so "voice" fakes are fair.
- Rotate the four fake types across the week, so players can't learn a single trick.
- The fake should be funny too, not just wrong.
- Fairness check: a friend should find it within 3 guesses most of the time. If nobody gets it, add a stronger plant early in the chat.

## 9. README checklist

- One-line pitch and a screenshot.
- How to play (3 lines).
- How daily content works (the puzzle bank, the daily post, the mod fallback).
- How to run it locally and in a playtest subreddit.
- Tech: Devvit Web, Redis, where the answer checking lives.
- Credits and an AI-tools note (puzzles drafted with help, edited by Jonathan).

## 10. Definition of done

- [ ] Playable on mobile in the public test subreddit (fewer than 200 members)
- [ ] Answer checked on the server, never sent early
- [ ] One scored play per day, progress survives refresh
- [ ] Hints, reveal and explanation work for all four fake types
- [ ] Daily post created automatically; mod menu fallback works; no double posts
- [ ] Puzzle bank covers Dec 7–Dec 20 and `npm run validate:puzzles -- --full` passes
- [ ] Leaderboard, streak and share text work
- [ ] README done; app uploaded and **not published**; Devpost submitted with the app listing link
