# Spot the Fake

A Devvit Web daily game for Reddit's Game of the Day hackathon.

- **Read BUILD.md before writing code.** Section 3A says which terminal owns which files. Edit only your lane's files.
- **The contract** is `src/shared/types.ts`, `src/shared/game.ts` and `src/shared/api.md`. Only the central terminal edits `src/shared`. Lanes ask for changes in their handoff's `NEEDS` line.
- **Devvit rules and code style:** follow AGENTS.md (type aliases, named exports, no type casts, `@devvit/web` only). Don't invent Devvit APIs. Confirm them in `node_modules/@devvit/*` first.
- **The answer never reaches the client early.** No `fakeId`, `fakeType`, `explanation` or still-locked hints before the round ends.
- **Before every commit or handoff**, run `npm run check` (typecheck, lint, test, validate:puzzles, guard:client). It must pass. `guard:client` fails if `src/client` imports `content/` or `src/server`.
- **Never run `devvit publish`.** Only the central terminal runs `devvit upload` and playtests.
