// Guard for rule 3 (the answer never reaches the client). Owned by central.
// Fails if any file in src/client imports the puzzle bank (content/) or server code (src/server),
// because Vite would bundle it, answers included, into the client.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const clientDir = join(root, 'src', 'client');
const forbidden = [
  join(root, 'content') + sep,
  join(root, 'src', 'server') + sep,
];

const IMPORT_RE =
  /(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)['"]([^'"]+)['"]/g;

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });

const problems: string[] = [];
for (const file of walk(clientDir)) {
  for (const match of readFileSync(file, 'utf8').matchAll(IMPORT_RE)) {
    const spec = match[1];
    if (spec === undefined || !spec.startsWith('.')) continue;
    const target = resolve(dirname(file), spec);
    if (forbidden.some((dir) => (target + sep).startsWith(dir))) {
      problems.push(`${relative(root, file)} imports ${spec}`);
    }
  }
}

if (problems.length > 0) {
  console.error(
    'src/client must not import content/ or src/server (the answer would ship to the client):'
  );
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(
  'guard:client: src/client imports nothing from content/ or src/server'
);
