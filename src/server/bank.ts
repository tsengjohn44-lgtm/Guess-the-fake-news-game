// The puzzle bank, bundled into the server at build time. The server can't read
// files at runtime, so Vite inlines content/puzzles.json (owned by the content lane).
import bankText from '../../content/puzzles.json?raw';
import type { Puzzle } from '../shared/types';
import { parseBank } from './puzzles';

export const bank: readonly Puzzle[] = parseBank(bankText);
