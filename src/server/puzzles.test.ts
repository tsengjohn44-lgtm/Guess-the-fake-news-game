import { describe, expect, it, vi } from 'vitest';
import bankText from '../../content/puzzles.json?raw';
import {
  findPuzzle,
  parseBank,
  puzzleDateFor,
  toPublicPuzzle,
} from './puzzles';

const entry = {
  date: '2026-12-05',
  number: 1,
  title: 'Test Chat',
  cast: [
    {
      id: 'a',
      name: 'A',
      avatar: '🦊',
      bio: 'b',
      style: 's',
      secretCast: 'LEAK_C',
    },
    { id: 'b', name: 'B', avatar: '🐢', bio: 'b', style: 's' },
    { id: 'c', name: 'C', avatar: '🐙', bio: 'b', style: 's' },
  ],
  messages: [
    { id: 'm1', from: 'a', time: '9:41 PM', text: 'one', isFake: 'LEAK_M' },
    { id: 'm2', from: 'b', time: '9:42 PM', text: 'two' },
    {
      id: 'm3',
      from: 'c',
      time: '9:43 PM',
      text: 'C left the chat',
      leftChat: true,
    },
  ],
  fakeId: 'm2',
  fakeType: 'voice',
  hints: ['HINT_ONE', 'HINT_TWO'],
  explanation: 'EXPLANATION',
  authorNotes: 'LEAK_P',
};

const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {});

describe('parseBank', () => {
  it('keeps valid puzzles', () => {
    expect(parseBank(JSON.stringify([entry]))).toHaveLength(1);
  });

  it('skips bad entries instead of crashing', () => {
    const spy = quiet();
    expect(parseBank('not json')).toEqual([]);
    expect(parseBank('{}')).toEqual([]);
    const bank = parseBank(
      JSON.stringify([
        { ...entry, fakeId: 'm9' },
        { ...entry, fakeId: 'm3' },
        { ...entry, date: '2026-13-01' },
        { ...entry, hints: ['only one'] },
        { ...entry, date: '2026-12-06' },
      ])
    );
    expect(bank.map((p) => p.date)).toEqual(['2026-12-06']);
    spy.mockRestore();
  });

  it('accepts every puzzle in content/puzzles.json', () => {
    const raw: unknown = JSON.parse(bankText);
    const count = Array.isArray(raw) ? raw.length : -1;
    expect(parseBank(bankText)).toHaveLength(count);
  });
});

describe('toPublicPuzzle', () => {
  it('sends no server-only or unknown fields', () => {
    const [puzzle] = parseBank(JSON.stringify([entry]));
    if (puzzle === undefined) throw new Error('fixture should parse');
    const pub = toPublicPuzzle(puzzle);
    expect(Object.keys(pub).sort()).toEqual(
      ['cast', 'date', 'messages', 'number', 'title'].sort()
    );
    const json = JSON.stringify(pub);
    for (const secret of [
      'fakeId',
      'fakeType',
      'hints',
      'explanation',
      'HINT_ONE',
      'HINT_TWO',
      'EXPLANATION',
      'LEAK_P',
      'LEAK_C',
      'LEAK_M',
    ]) {
      expect(json).not.toContain(secret);
    }
    expect(pub.messages[2]).toEqual({
      id: 'm3',
      from: 'c',
      time: '9:43 PM',
      text: 'C left the chat',
      leftChat: true,
    });
    expect(pub.messages[1]).not.toHaveProperty('leftChat');
  });
});

describe('puzzleDateFor / findPuzzle', () => {
  const now = new Date('2026-12-07T03:00:00Z');

  it('uses postData.date when it is a real date, else today (UTC)', () => {
    expect(puzzleDateFor({ date: '2026-12-05' }, now)).toBe('2026-12-05');
    expect(puzzleDateFor(undefined, now)).toBe('2026-12-07');
    expect(puzzleDateFor({ date: 'tomorrow' }, now)).toBe('2026-12-07');
    expect(puzzleDateFor({ date: '2026-02-30' }, now)).toBe('2026-12-07');
  });

  it('finds by date', () => {
    const bank = parseBank(JSON.stringify([entry]));
    expect(findPuzzle(bank, '2026-12-05')?.title).toBe('Test Chat');
    expect(findPuzzle(bank, '2026-12-06')).toBeUndefined();
  });
});
