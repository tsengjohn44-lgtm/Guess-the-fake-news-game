# Devpost submission draft

A draft for Jonathan to edit and paste into the Devpost form. Lines marked **[Jonathan]** need your own words or a link. Lines marked **[verify]** depend on work that may not be merged yet: cut them if it isn't.

---

## Project name

Spot the Fake

## Elevator pitch (200 characters max)

> A daily Reddit game: read a funny group chat and find the one fake message in 3 guesses. Every fake is provable from the chat itself. Hints, streaks and spoiler-free sharing.

## Links

- **App listing (required):** [Jonathan] from the developer portal after `devvit upload`. Do **not** publish the app.
- **Demo post (required):** [Jonathan] a post in r/guess_da_fake_new_dev (public, fewer than 200 members).
- **Repo (optional):** https://github.com/tsengjohn44-lgtm/Guess-the-fake-news-game
- **Video (optional, under 1 minute):** [Jonathan] see the shot list at the bottom.

## Built with

devvit, reddit, typescript, react, tailwindcss, hono, redis, vite, vitest, claude-code

---

## About the project

### Inspiration

Every group chat has that one message where you think, *wait, that doesn't add up.* Someone says they were out of town all weekend, then mentions what they heard in the kitchen on Saturday night. Spot the Fake turns that moment into a daily puzzle. **[Jonathan]** add a line about why you wanted to build it.

### What it does

Every day there's a new post with a short, funny group chat: 10–14 messages between 3–5 friends. Exactly one message is fake, and the chat itself proves it. Tap the message you think is fake. You get three guesses, and each wrong guess unlocks a hint. When the round ends, the game highlights the fake, explains why it couldn't be real, and shows your score, your streak and a spoiler-free result you can share in the comments.

Every fake is one of four kinds, and they rotate so no single trick works every day:

- **Contradiction:** it clashes with something said earlier.
- **Timeline:** it couldn't have been sent yet, like replying to a joke before it's made or texting after leaving the chat.
- **Voice:** it breaks the sender's texting style. The ALL CAPS grandma suddenly writes "no cap that jello slaps fr."
- **Knowledge:** the sender knows something they couldn't know yet.

**[verify]** A scheduled job posts each day's puzzle at midnight UTC, and moderators have a "Post today's puzzle" menu item as a fallback. A daily leaderboard and "what % found it" stats appear after your round.

### How I built it

- **Devvit Web:** a React + Tailwind client in the post, and a Hono server on Devvit's serverless runtime. Redis saves each player's progress, so one scored play per day survives a refresh.
- **The answer never reaches the browser early.** The server strips the fake's id, its type, the hints and the explanation before sending a puzzle. It copies the public fields one by one, so a stray field can't leak. Hints come one at a time, and the answer only arrives once the round is over. A build check fails if client code ever imports the puzzle bank.
- **Validated daily content.** Puzzles are authored data in the repo, one per date. A validator runs on every build and rejects missing fields, a fake that matches no message, repeated dates, gaps between dates, a cast or message count out of range, and empty hints. It also flags fairness slips that would create a second provable fake, such as a message from someone who already left the chat or a clock that runs backwards.
- **Built with Claude Code in four parallel sessions:** a coordinator plus UI, server and content lanes, each in its own git worktree. A shared contract file defines every type and route, and each lane owns only its own files, so four sessions could work at once without stepping on each other.

### Challenges I ran into

- **Making fakes fair.** A funny fake is easy. A fake that's provable, and is the *only* provable message, is hard. One stray capital letter from the "all lowercase" friend creates a second voice fake. Every non-fake message had to match its sender's style exactly.
- **Keeping the answer secret** while still letting the client animate hints and the reveal smoothly.
- **Coordinating parallel work** under a hackathon deadline: the contract had to be fixed before anyone started.

### Accomplishments I'm proud of

- 14 days of puzzles (Dec 7–20), each one checked by the validator and hand-edited. **[verify]** that every puzzle has been edited (content/REVIEW.md).
- Answer checking that lives only on the server, with a build-time guard.
- **[verify]** A mobile-first chat that looks and feels like a real phone group chat at 375px wide.

### What I learned

**[Jonathan]** in your own words. Some candidates: plant the clue in the first few messages or nobody can find it; a fixed contract is what makes parallel work possible; Devvit Web made Redis and posting easy.

### What's next for Spot the Fake

- **Community chats:** players submit a cast, a chat and the fake, and moderators approve them into the daily queue.
- More puzzle themes (holidays, office chats, family chats) and harder "expert" days.

---

## Video shot list (under 60 seconds)

1. **0–5 s:** the post in the feed. "One of these messages is fake."
2. **5–25 s:** scroll the chat, tap a character to show their texting style, make a wrong guess and show the hint.
3. **25–40 s:** find the fake. Show the reveal animation and explanation, the score and the streak.
4. **40–55 s:** copy the share text and show it in the comments. **[verify]** the leaderboard.
5. **55–60 s:** "New chat every day. Spot the Fake."
