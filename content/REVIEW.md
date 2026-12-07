# Puzzle review

Every puzzle in `puzzles.json` is a **draft** written by Claude Code. Jonathan edits each one (BUILD.md section 8) and ticks its box here. Nothing is final until it's ticked.

When you edit a puzzle, check:

- **Fair:** the fake can be proven from the chat alone, and only that one message can be.
- **Plant:** the fact or voice the fake breaks shows up in the first 3–4 messages.
- **Voices:** every other message matches its sender's `style`, so there's no second "voice" fake by accident.
- **Funny:** the fake is a joke too, not just wrong.
- **Hints:** hint 1 is vague and hint 2 points at the right person or fact.

Run `npm run validate:puzzles` after each edit. Run `npm run validate:puzzles -- --full` to also require every date from Dec 7 to Dec 20.

| Edited by Jonathan | Date | # | Title | Type | Fake |
|---|---|---|---|---|---|
| [ ] | 2026-12-07 | 1 | The Pad Thai Incident | contradiction | m11 Theo |
| [ ] | 2026-12-08 | 2 | Secret Santa | timeline (left chat) | m13 Ben |
| [ ] | 2026-12-09 | 3 | Christmas Dinner Duty | voice | m11 Grandma |
