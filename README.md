# Spot the Fake 🕵️

**A daily Reddit game: read a short, funny group chat and find the one message that's fake.**

Built on [Devvit Web](https://developers.reddit.com/docs) for Reddit's *Game of the Day* hackathon.

<!-- TODO(Jonathan): docs/screenshot.png is a placeholder. Overwrite it with a real playtest screenshot (phone width, mid-round), keeping the same file name. -->
<img src="docs/screenshot.png" alt="Spot the Fake: a group chat mid-round on a phone" width="300">

**Play it:** [r/guess_da_fake_new_dev](https://www.reddit.com/r/guess_da_fake_new_dev/) is the playtest subreddit, and the app posts a new puzzle there every day.
<!-- TODO(Jonathan): once the demo post is up, link it here too: https://www.reddit.com/r/guess_da_fake_new_dev/comments/... -->

## How to play

1. Every day there's a new group chat: 10–14 messages between 3–5 friends. **Exactly one message is fake**, and the chat itself proves it.
2. Tap the message you think is fake. You get **3 guesses**, and each wrong guess unlocks a hint.
3. Find it on guess 1, 2 or 3 for 3, 2 or 1 points. Then see why it was fake, keep your streak going and share your result without spoilers.

```
Spot the Fake #12 🕵️
❌✅  found it on guess 2
🔥 streak: 4
```

### The four kinds of fake

Every fake can be proven from the chat. There's no guessing at random.

| Type | What gives it away |
|---|---|
| **Contradiction** | It clashes with something said earlier: "I've never seen snow" followed by "remember our snowman last winter?" |
| **Timeline** | It couldn't have been sent yet: someone replies to a joke before it's made, or texts after they've left the chat. |
| **Voice** | It breaks the sender's texting style. Grandma types in ALL CAPS and signs every message, until suddenly she doesn't. |
| **Knowledge** | The sender knows something they couldn't know yet, like the baby's name before the reveal. |

Tap any character to see their bio and texting style. The types rotate through the week, so no single trick works every day.

## How daily content works

- **Puzzle bank.** Every puzzle is authored data in [`content/puzzles.json`](content/puzzles.json), one per UTC date. The bank covers December 7–20, 2026. The app makes no network or AI calls while it runs.
- **Validator.** `npm run validate:puzzles` blocks the build if any puzzle breaks a rule:
  - a field is missing, or `fakeId` doesn't match a message;
  - two puzzles share a date, or there's a gap between dates;
  - the cast isn't 3–5 characters, or there aren't 10–14 messages;
  - a message comes from someone who isn't in the cast;
  - a hint or the explanation is empty.

  It also catches fairness slips that would create a second provable fake, such as a clock that runs backwards, or a message from someone who already left the chat. `npm run validate:puzzles -- --full` also requires a puzzle for every date from Dec 7 to Dec 20.
- **Old posts stay on topic.** Each post stores its date (`postData: { date }`), so an old post keeps showing its own chat and its comments keep discussing that day.
- **When the bank runs out,** players see a friendly "New puzzle tomorrow!" screen, not an error.

### How the daily post works

The app posts each day's puzzle by itself. Three paths call the same function (`postDailyPuzzle` in `src/server/daily.ts`), so they all follow the same rules.

- **Hourly scheduler.** The `daily-post` task in `devvit.json` runs at the top of every hour (cron `0 * * * *`). Each run works out the current UTC date and posts that date's puzzle as "Spot the Fake #N: Title". The first run after 00:00 UTC creates the post, and the other 23 see it's already posted and skip. A run that fires up to 10 minutes early, just before midnight, counts as the new day.
- **Why hourly instead of once a day.** If Reddit refuses a post, the run releases its claim and the next hour tries again, so one failed run doesn't cost a whole day's puzzle.
- **Mod fallback.** Moderators can choose **Post today's puzzle** from the subreddit menu to post today's puzzle by hand.
- **On install.** Installing the app posts today's puzzle right away, so a new subreddit doesn't wait until midnight.
- **Never posted twice.** Before posting, every path claims `posted:{date}` in Redis with an atomic set-if-absent, and only one caller can win it. The others report "already posted", or "busy" while the post is still being created. If a claim has been stuck for more than 3 minutes, one later run may take it over.
- **No puzzle, no post.** If the bank has nothing for a date, the scheduler logs an error and doesn't post.

## Reddit features

- **One scored play per person per day.** Progress is saved on the server, so refreshing mid-round doesn't reset it.
- **Streaks** count the days in a row you finished a puzzle.
- **Daily leaderboard** (score, then fastest solve) and **"what % found it" stats** appear after your round.
- **Spoiler-free share text** to copy into the comments, which become the spoiler discussion.
- **Reddit in-jokes.** Several chats nod to classic Reddit memes, like "Username Checks Out" and "Instructions Unclear", and the reveal names the meme.

## Tech

- **Devvit Web** app: a React 19 + Tailwind client in Reddit's post iframe, and a Hono server on Devvit's serverless runtime.
- **Redis** (via `@devvit/web/server`) stores play state, streaks, the leaderboard, stats and the posted-date guard.
- **Answer checking happens only on the server.** The client gets each puzzle without `fakeId`, `fakeType`, hints or the explanation. The server copies the public fields one by one, so a stray field in the bank can't leak. Hints arrive one at a time as wrong guesses unlock them, and the answer comes back only when the round is over. A build check (`npm run guard:client`) fails if client code imports the puzzle bank or server code.
- **One shared contract.** The types in `src/shared/types.ts` and the routes in `src/shared/api.md` are used by both client and server.

| Route | What it does |
|---|---|
| `GET /api/puzzle` | Today's chat (public fields only) plus your saved progress and streak |
| `POST /api/guess` | Checks one accusation. Returns a hint, or the reveal when the round ends |
| `GET /api/leaderboard` | Today's top 10 and your rank |
| `GET /api/stats` | How many players found it on guess 1, 2, 3 or not at all |

## Run it yourself

You need Node 24 (see `.nvmrc`) and a Reddit account with access to the [Devvit developer platform](https://developers.reddit.com).

```bash
npm install
npm run login        # devvit login
npm run dev          # devvit playtest: installs to r/guess_da_fake_new_dev, reinstalls on every save, streams logs
npm run check        # typecheck, lint, tests, puzzle validator, client import guard
```

To playtest somewhere else, run `npx devvit playtest your_subreddit` with a test subreddit you moderate (fewer than 200 members), or change `dev.subreddit` in `devvit.json`. Installing the app posts today's puzzle. After that, the subreddit's mod menu has **Post today's puzzle**, plus **Create a new post** for throwaway test posts (it skips the once-per-day guard). `npm run deploy` runs every check and then uploads with `devvit upload`.

### Writing a puzzle

Add an entry to `content/puzzles.json` (the shape is `Puzzle` in `src/shared/types.ts`). Then run `npm run validate:puzzles`. A good puzzle:

- plants the fact or voice the fake will break in the first 3–4 messages;
- gives every character a texting style you can see, so voice fakes are fair;
- makes the fake funny too, not just wrong;
- stays PG-13, with no real people and no politics.

## Credits

Made by Jonathan ([@tsengjohn44-lgtm](https://github.com/tsengjohn44-lgtm)) for Reddit's Game of the Day hackathon. MIT licensed (see [LICENSE](LICENSE)).

**AI tools:** the app was built with [Claude Code](https://claude.com/claude-code).
