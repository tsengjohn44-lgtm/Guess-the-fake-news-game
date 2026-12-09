# Devpost submission

Copy each section into the matching field of the Devpost form. Only three things are left, each marked **TODO**: the app listing link, the demo post link and the video. Everything else is ready to paste.

Deadline: Tue Dec 8, 9:00 PM ET (6:00 PM PT). Don't publish the app: the listing link comes from `devvit upload` alone.

---

## Project name

Spot the Fake

## Elevator pitch (200 characters max)

> A daily Reddit game: read a funny group chat and find the one fake message in 3 guesses. Every fake is provable from the chat. Hints, streaks and a daily leaderboard.

## Links and hackathon questions

- **App listing link (required):** **TODO:** paste the app's page from the developer portal (https://developers.reddit.com/apps/guess-da-fake-news after `devvit upload`).
- **Demo post link (required):** **TODO:** paste the URL of today's puzzle post in r/guess_da_fake_new_dev.
- **Playtest subreddit:** https://www.reddit.com/r/guess_da_fake_new_dev/
- **Code repository (optional):** https://github.com/tsengjohn44-lgtm/Guess-the-fake-news-game
- **Video demo (optional, under 1 minute):** **TODO:** paste the video link (YouTube, Vimeo or similar). Shot list at the bottom of this file.

## Built with

devvit, reddit, typescript, react, tailwindcss, hono, redis, vite, vitest, claude-code

## Image gallery

Upload `docs/screenshot.png`, the same screenshot as the README.

---

## About the project

### Inspiration

Every group chat has that one message where you stop and think, *wait, that doesn't add up.* Someone says they were away all weekend, then mentions what they heard in the kitchen on Saturday night. Spot the Fake turns that moment into a daily puzzle that fits right into a Reddit feed, where the comments already work like a group chat.

### What it does

Every day the app posts a short, funny group chat: 10–14 messages between 3–5 friends. Exactly one message is fake, and the chat itself proves it. Tap the message you think is fake. You get three guesses, and each wrong guess unlocks a hint. When the round ends, the game highlights the fake, explains why it couldn't be real, and shows your score, your streak, today's leaderboard and how many players found it on each guess. A spoiler-free result is ready to paste into the comments.

Every fake is one of four kinds, and they rotate so no single trick works every day:

- **Contradiction:** it clashes with something said earlier.
- **Timeline:** it couldn't have been sent yet, like replying to a joke before it's made or texting after leaving the chat.
- **Voice:** it breaks the sender's texting style. The ALL CAPS grandma suddenly writes "no cap that jello slaps fr."
- **Knowledge:** the sender knows something they couldn't know yet.

Several chats nod to classic Reddit memes, like "Username Checks Out", "Instructions Unclear" and "Banana for Scale". Sometimes the meme line is the fake and sometimes it's a red herring, and the reveal names the meme either way.

### How I built it

- **Devvit Web:** a React + Tailwind client inside the post, and a Hono server on Devvit's serverless runtime. Redis stores each player's progress, so one scored play per day survives a refresh, along with streaks, the leaderboard and the stats.
- **The answer never reaches the browser early.** The server strips the fake's id, its type, the hints and the explanation before sending a puzzle. It copies the public fields one by one, so a stray field can't leak. Hints come one at a time, and the answer arrives only once the round is over. A build check fails if client code ever imports the puzzle bank.
- **A daily post that runs itself.** A scheduled task runs every hour. The first run after midnight UTC posts the day's puzzle, and later runs see it's already posted and skip, so a failed run is retried an hour later. Moderators have a "Post today's puzzle" menu item as a fallback, and installing the app posts right away. Every path claims the date in Redis first, so a day is never posted twice.
- **Validated daily content.** Puzzles are authored data in the repo, one per date. A validator runs on every build and rejects missing fields, a fake that matches no message, repeated dates, gaps between dates, a cast or message count out of range, and empty hints. It also flags fairness slips that would create a second provable fake, such as a message from someone who already left the chat or a clock that runs backwards.
- **Built with Claude Code in four parallel sessions:** a coordinator plus UI, server and content lanes, each in its own git worktree. A shared contract file defines every type and route, and each lane owns only its own files, so all four could work at once. The puzzles were drafted with Claude Code and checked by the validator.

### Challenges I ran into

- **Making fakes fair.** A funny fake is easy. A fake that's provable, and is the *only* provable message, is hard. One stray capital letter from the "all lowercase" friend creates a second voice fake, so every other message has to match its sender's style exactly.
- **Keeping the answer secret** while the client still animates hints and the reveal smoothly.
- **Posting exactly once a day.** The scheduler, the mod menu and the install trigger can all fire at once, so posting needed an atomic claim in Redis, plus a way to recover when a post fails.
- **Coordinating parallel work** under a hackathon deadline: the contract had to be fixed before anyone started.

### Accomplishments that I'm proud of

- Two weeks of daily puzzles (Dec 7–20), all checked by the validator on every build, with the four fake types rotating.
- Answer checking that lives only on the server, backed by a build-time guard.
- A daily post that creates itself, retries on failure and never posts the same day twice.

### What I learned

- A fake is only fair if the clue is planted early. When nobody finds it, the fix is a stronger plant in the first few messages, not a harder fake.
- Deciding the contract first is what makes parallel work possible. Once the types and routes were fixed, the UI, the server and the content could be built at the same time against them.
- Devvit Web covers what a daily game needs: Redis for state, a scheduler for the daily post, and menu actions for moderators.

### What's next for Spot the Fake

- **Community chats:** players submit a cast, a chat and the fake, and moderators approve them into the daily queue.
- More themes (holidays, office chats, family chats) and harder "expert" days.

---

## Video shot list (under 60 seconds)

1. **0–5 s:** the post in the feed. "One of these messages is fake."
2. **5–25 s:** scroll the chat, tap a character to show their texting style, make a wrong guess and show the hint.
3. **25–40 s:** find the fake. Show the reveal and explanation, the score and the streak.
4. **40–55 s:** open the leaderboard and stats, then copy the share text into the comments.
5. **55–60 s:** "A new chat every day. Spot the Fake."
