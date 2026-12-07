// Placeholder from central so `npm run check` runs end to end.
// The content lane owns this file and replaces it with every rule in BUILD.md section 5.
import { readFileSync } from 'node:fs';
import { isPuzzle } from '../src/shared/game';

const bankUrl = new URL('../content/puzzles.json', import.meta.url);
const bank: unknown = JSON.parse(readFileSync(bankUrl, 'utf8'));

if (!Array.isArray(bank)) {
  console.error('content/puzzles.json must be a JSON array');
  process.exit(1);
}

const bad = bank.findIndex((p) => !isPuzzle(p));
if (bad !== -1) {
  console.error(
    `content/puzzles.json: puzzle at index ${bad} has a missing or wrong-typed field`
  );
  process.exit(1);
}

console.log(
  `validate:puzzles: ${bank.length} puzzle(s) have the right shape (placeholder checks only)`
);
