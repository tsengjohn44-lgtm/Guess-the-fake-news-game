# Puzzle review

Every puzzle in `puzzles.json` is a **draft** written by Claude Code. Jonathan edits each one (BUILD.md section 8) and ticks its box here. Nothing is final until it's ticked.

When you edit a puzzle, check:

- **Fair:** the fake can be proven from the chat alone, and only that one message can be.
- **Plant:** the fact or voice the fake breaks shows up in the first 3–4 messages.
- **Voices:** every other message matches its sender's `style`, so there's no second "voice" fake by accident.
- **Funny:** the fake is a joke too, not just wrong.
- **Hints:** hint 1 is vague and hint 2 points at the right person or fact.

Run `npm run validate:puzzles` after each edit. Run `npm run validate:puzzles -- --full` to also require every date from Dec 7 to Dec 20.

| Edited by Jonathan | Date | # | Title | Type | Fake | Source |
|---|---|---|---|---|---|---|
| [ ] | 2026-12-07 | 1 | The Pad Thai Incident | contradiction | m11 Theo | — |
| [ ] | 2026-12-08 | 2 | Secret Santa | timeline (left chat) | m13 Ben | — |
| [ ] | 2026-12-09 | 3 | Christmas Dinner Duty | voice | m11 Grandma | [Instructions Unclear](https://knowyourmeme.com/memes/instructions-unclear) (real line: m12 Danny) |
| [ ] | 2026-12-10 | 4 | The Name Reveal | knowledge | m9 Uncle Vic | [Edit: Thanks for the Gold Kind Stranger!](https://knowyourmeme.com/memes/edit-thanks-for-the-gold-kind-stranger) (real line: m6 Uncle Vic) |
| [ ] | 2026-12-11 | 5 | The Haircut | timeline (reply before it's said) | m8 Leo | [Thanks, I Hate It](https://knowyourmeme.com/memes/thanks-i-hate-it) (real line: m5 Jay) |
| [ ] | 2026-12-12 | 6 | Front Row Tickets | contradiction | m8 Kev | [Banana for Scale](https://knowyourmeme.com/memes/banana-for-scale) (in the fake) |
| [ ] | 2026-12-13 | 7 | Where's Pickles? | knowledge | m7 Fern | [If It Fits I Sits](https://knowyourmeme.com/memes/if-it-fits-i-sits) (in the fake) |
| [ ] | 2026-12-14 | 8 | Party Committee | voice | m10 Brenda | [Ah, I See You're a Man of Culture As Well](https://knowyourmeme.com/memes/ah-i-see-youre-a-man-of-culture-as-well) (the fake) |
| [ ] | 2026-12-15 | 9 | Dating Profile Help | contradiction | m11 Zara | [Username Checks Out](https://knowyourmeme.com/memes/username-checks-out) (real line: m8 Rory) |
| [ ] | 2026-12-16 | 10 | The Morning After | knowledge | m8 Eli | [I'm In This Photo and I Don't Like It](https://knowyourmeme.com/memes/im-in-this-photo-and-i-dont-like-it) (real line: m5 Wes) |
| [ ] | 2026-12-17 | 11 | Neighborhood Watch | timeline (left chat) | m12 Doug | — |
| [ ] | 2026-12-18 | 12 | Game Night | voice | m10 Quinn | — |
| [ ] | 2026-12-19 | 13 | The Seating Chart | knowledge | m8 Paz | — |
| [ ] | 2026-12-20 | 14 | Ski Cabin | contradiction | m10 Mateo | — |

Fake types: contradiction 4, knowledge 4, timeline 3, voice 3. Each run of four days uses all four types, and no type repeats on back-to-back days.

**Meme nods (Dec 9–16).** Each of these chats nods to a Reddit meme that has a Know Your Meme entry (linked in Source). The meme line is the fake on Dec 12–14 and a real message on the other five days, so players can't just hunt for the meme. Each explanation names its meme. Only the catchphrases are used: the cast is fictional, and there are no pasted posts or real usernames. Some Know Your Meme galleries are cruder than the game, so don't link them anywhere players can see.
