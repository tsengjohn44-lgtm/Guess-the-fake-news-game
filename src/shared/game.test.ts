import { describe, expect, it } from 'vitest';
import { buildShareText, isPuzzle, pointsFor, utcDate } from './game';

describe('pointsFor', () => {
  it('scores 3/2/1 for guesses 1/2/3 and 0 otherwise', () => {
    expect([1, 2, 3].map(pointsFor)).toEqual([3, 2, 1]);
    expect(pointsFor(null)).toBe(0);
    expect(pointsFor(4)).toBe(0);
  });
});

describe('utcDate', () => {
  it('uses the UTC day, not the local day', () => {
    expect(utcDate(new Date('2026-12-05T23:30:00-05:00'))).toBe('2026-12-06');
    expect(utcDate(new Date('2026-12-05T00:00:00Z'))).toBe('2026-12-05');
  });
});

describe('buildShareText', () => {
  it('matches the BUILD.md example', () => {
    expect(
      buildShareText(12, { status: 'found', guesses: ['m3', 'm7'] }, 4)
    ).toBe('Spot the Fake #12 🕵️\n❌✅  found it on guess 2\n🔥 streak: 4');
  });

  it('handles a first-guess find and a miss', () => {
    expect(
      buildShareText(1, { status: 'found', guesses: ['m2'] }, 1)
    ).toContain('✅  found it on guess 1');
    expect(
      buildShareText(1, { status: 'missed', guesses: ['m1', 'm2', 'm3'] }, 0)
    ).toContain("❌❌❌  didn't find it");
  });

  it('returns null while the round is still going', () => {
    expect(
      buildShareText(1, { status: 'playing', guesses: ['m1'] }, 0)
    ).toBeNull();
    expect(buildShareText(1, { status: 'new', guesses: [] }, 0)).toBeNull();
  });
});

describe('isPuzzle', () => {
  const valid = {
    date: '2026-12-05',
    number: 1,
    title: 'Test',
    cast: [{ id: 'a', name: 'A', avatar: '🙂', bio: 'b', style: 's' }],
    messages: [
      { id: 'm1', from: 'a', time: '9:41 PM', text: 'hi' },
      {
        id: 'm2',
        from: 'a',
        time: '9:42 PM',
        text: 'A left the chat',
        leftChat: true,
      },
    ],
    fakeId: 'm1',
    fakeType: 'voice',
    hints: ['one', 'two'],
    explanation: 'why',
  };

  it('accepts a well-formed puzzle', () => {
    expect(isPuzzle(valid)).toBe(true);
  });

  it('rejects missing fields, a bad fakeType and the wrong number of hints', () => {
    const { explanation: _omit, ...missing } = valid;
    expect(isPuzzle(missing)).toBe(false);
    expect(isPuzzle({ ...valid, fakeType: 'lie' })).toBe(false);
    expect(isPuzzle({ ...valid, hints: ['only one'] })).toBe(false);
    expect(isPuzzle(null)).toBe(false);
  });
});
