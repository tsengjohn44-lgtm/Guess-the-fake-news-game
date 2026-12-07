import { describe, expect, it } from 'vitest';
import { FULL_END, FULL_START, validateBank } from './validate-puzzles';

type Msg = {
  id: string;
  from: string;
  time: string;
  text: string;
  leftChat?: boolean;
};

// Senders repeat ann, bo, cy, ann, bo, ... so m2, m5 and m8 are Bo's.
const messages = (): Msg[] =>
  Array.from({ length: 10 }, (_, i) => ({
    id: `m${i + 1}`,
    from: ['ann', 'bo', 'cy'][i % 3] ?? 'ann',
    time: `9:${String(10 + i).padStart(2, '0')} PM`,
    text: `message ${i + 1}`,
  }));

/** A valid puzzle. Tests break one thing at a time. */
const puzzle = (date: string, number: number) => ({
  date,
  number,
  title: 'Test Chat',
  cast: [
    { id: 'ann', name: 'Ann', avatar: '🦊', bio: 'bio', style: 'style' },
    { id: 'bo', name: 'Bo', avatar: '🐢', bio: 'bio', style: 'style' },
    { id: 'cy', name: 'Cy', avatar: '🐙', bio: 'bio', style: 'style' },
  ],
  messages: messages(),
  fakeId: 'm5',
  fakeType: number % 2 === 0 ? 'voice' : 'contradiction',
  hints: ['vague hint', 'specific hint'],
  explanation: 'why it is fake',
});

/** `count` valid puzzles on consecutive dates starting at `start`, numbered from 1. */
const run = (start: string, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return puzzle(d.toISOString().slice(0, 10), i + 1);
  });

const errorsOf = (bank: unknown, full = false): string =>
  validateBank(bank, { full }).errors.join('\n');

describe('validateBank: the bank', () => {
  it('accepts a valid bank', () => {
    const report = validateBank(run('2026-12-07', 3), { full: false });
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.puzzles).toHaveLength(3);
  });

  it('accepts an empty bank without --full', () => {
    expect(validateBank([], { full: false }).errors).toEqual([]);
  });

  it('rejects anything that is not an array', () => {
    expect(errorsOf({})).toContain('must be a JSON array');
  });

  it('rejects a repeated date and a repeated number', () => {
    const bank = run('2026-12-07', 2);
    bank.push(puzzle('2026-12-08', 2));
    const errors = errorsOf(bank);
    expect(errors).toContain('date 2026-12-08 is used by 2 puzzles');
    expect(errors).toContain('puzzle #2 is used on');
  });

  it('rejects numbers that do not go up with the date', () => {
    const bank = run('2026-12-07', 2)
      .reverse()
      .map((p, i) => ({ ...p, number: i + 1 }));
    expect(errorsOf(bank)).toContain('numbers must go up with the date');
  });
});

describe('validateBank: gaps and --full', () => {
  it('only checks for gaps between dates that exist', () => {
    // Starts after FULL_START and ends before FULL_END, with no gap inside: passes.
    expect(errorsOf(run('2026-12-10', 3))).toBe('');
  });

  it('reports the missing dates inside a gap', () => {
    const bank = [puzzle('2026-12-07', 1), puzzle('2026-12-10', 2)];
    expect(errorsOf(bank)).toContain(
      'gap: no puzzle for 2026-12-08, 2026-12-09 (between 2026-12-07 and 2026-12-10)'
    );
  });

  it('--full requires every date from FULL_START to FULL_END', () => {
    const report = validateBank(run(FULL_START, 3), { full: true });
    expect(report.errors.join('\n')).toContain(
      '--full: no puzzle for 2026-12-10'
    );
    expect(report.missingForFull).toHaveLength(11);
  });

  it('--full passes when the whole range is covered', () => {
    const bank = run(FULL_START, 14);
    expect(bank.at(-1)?.date).toBe(FULL_END);
    expect(errorsOf(bank, true)).toBe('');
  });

  it('without --full, uncovered dates are reported but are not errors', () => {
    const report = validateBank(run(FULL_START, 3), { full: false });
    expect(report.errors).toEqual([]);
    expect(report.missingForFull[0]).toBe('2026-12-10');
    expect(validateBank([], { full: false }).missingForFull).toHaveLength(14);
  });
});

describe('validateBank: one puzzle', () => {
  const one = (change: (p: ReturnType<typeof puzzle>) => object): string =>
    errorsOf([change(puzzle('2026-12-07', 1))]);

  it('reports a missing field and an unknown field', () => {
    expect(one(({ explanation: _e, ...rest }) => rest)).toContain(
      'missing "explanation"'
    );
    expect(one((p) => ({ ...p, hint: 'typo' }))).toContain(
      'unknown field "hint"'
    );
  });

  it('reports a missing field inside a message', () => {
    expect(
      one((p) => ({
        ...p,
        messages: p.messages.map(({ time: _t, ...m }) => m),
      }))
    ).toContain('messages[0]: missing "time"');
  });

  it('rejects a fakeId that matches no message', () => {
    expect(one((p) => ({ ...p, fakeId: 'm99' }))).toContain(
      'fakeId "m99" doesn\'t match'
    );
  });

  it('rejects a date that is not real and a bad fakeType', () => {
    expect(one((p) => ({ ...p, date: '2026-02-30' }))).toContain('not a real');
    expect(one((p) => ({ ...p, fakeType: 'lie' }))).toContain(
      '"fakeType" must be'
    );
  });

  it('needs 3 to 5 cast members', () => {
    expect(
      one((p) => ({
        ...p,
        cast: p.cast.slice(0, 2),
        messages: p.messages.map((m) => ({ ...m, from: 'ann' })),
      }))
    ).toContain('cast has 2 characters');
    const more = [
      { id: 'dee', name: 'Dee', avatar: '🐸', bio: 'b', style: 's' },
      { id: 'eve', name: 'Eve', avatar: '🦉', bio: 'b', style: 's' },
      { id: 'fay', name: 'Fay', avatar: '🐝', bio: 'b', style: 's' },
    ];
    expect(one((p) => ({ ...p, cast: [...p.cast, ...more] }))).toContain(
      'cast has 6 characters'
    );
  });

  it('needs 10 to 14 messages', () => {
    expect(one((p) => ({ ...p, messages: p.messages.slice(0, 9) }))).toContain(
      'has 9 messages'
    );
    const extra = Array.from({ length: 5 }, (_, i) => ({
      id: `x${i}`,
      from: 'ann',
      time: '9:59 PM',
      text: 'more',
    }));
    expect(
      one((p) => ({ ...p, messages: [...p.messages, ...extra] }))
    ).toContain('has 15 messages');
  });

  it("rejects a message whose sender isn't in the cast", () => {
    expect(
      one((p) => ({
        ...p,
        messages: p.messages.map((m, i) =>
          i === 2 ? { ...m, from: 'zed' } : m
        ),
      }))
    ).toContain('from "zed" is not in the cast');
  });

  it('rejects an empty hint or explanation, and two identical hints', () => {
    expect(one((p) => ({ ...p, hints: ['  ', 'specific'] }))).toContain(
      'hints[0] is empty'
    );
    expect(one((p) => ({ ...p, explanation: ' ' }))).toContain(
      'explanation is empty'
    );
    expect(one((p) => ({ ...p, hints: ['same', 'same'] }))).toContain(
      'the two hints are the same'
    );
  });

  it('rejects duplicate ids and an avatar that is not one emoji', () => {
    expect(
      one((p) => ({
        ...p,
        messages: p.messages.map((m, i) => (i === 1 ? { ...m, id: 'm1' } : m)),
      }))
    ).toContain('id is used by two messages');
    expect(
      one((p) => ({
        ...p,
        cast: p.cast.map((c, i) => (i === 0 ? { ...c, avatar: 'AB' } : c)),
      }))
    ).toContain('avatar must be a single emoji');
  });

  it('rejects times that run backwards, except across midnight', () => {
    expect(
      one((p) => ({
        ...p,
        messages: p.messages.map((m, i) =>
          i === 4 ? { ...m, time: '8:00 PM' } : m
        ),
      }))
    ).toContain('earlier than the message before it');
    expect(
      one((p) => ({
        ...p,
        messages: p.messages.map((m, i) => ({
          ...m,
          time: i < 5 ? `11:5${i} PM` : `12:0${i - 5} AM`,
        })),
      }))
    ).toBe('');
  });
});

describe('validateBank: leaving the chat', () => {
  /** Bo leaves at m4, then sends m5 and m8. */
  const boLeaves = (fakeId: string, fakeType: string) => {
    const p = puzzle('2026-12-07', 1);
    const msgs = p.messages.map((m, i) =>
      i === 3
        ? { ...m, from: 'bo', text: 'Bo left the chat', leftChat: true }
        : m
    );
    return { ...p, messages: msgs, fakeId, fakeType };
  };
  /** Same, but m8 goes to Ann, so m5 is Bo's only message after leaving. */
  const boLeavesThenSendsOne = (fakeId: string, fakeType: string) => {
    const p = boLeaves(fakeId, fakeType);
    return {
      ...p,
      messages: p.messages.map((m) =>
        m.id === 'm8' ? { ...m, from: 'ann' } : m
      ),
    };
  };

  it('accepts a timeline fake sent after its sender left', () => {
    expect(errorsOf([boLeavesThenSendsOne('m5', 'timeline')])).toBe('');
  });

  it('flags any other message sent after leaving as a second fake', () => {
    expect(errorsOf([boLeaves('m5', 'timeline')])).toContain(
      'messages[7] "m8": "bo" sends this after leaving the chat (m4), which makes it a second provable fake'
    );
  });

  it('wants fakeType "timeline" when the fake comes after leaving', () => {
    expect(errorsOf([boLeavesThenSendsOne('m5', 'voice')])).toContain(
      'fakeType should be "timeline"'
    );
  });

  it("rejects a fakeId that points at the 'left the chat' line", () => {
    expect(errorsOf([boLeavesThenSendsOne('m4', 'timeline')])).toContain(
      "which players can't accuse"
    );
  });
});

describe('validateBank: warnings', () => {
  it('warns, without failing, when two days in a row use the same fake type', () => {
    const bank = run('2026-12-07', 2).map((p) => ({ ...p, fakeType: 'voice' }));
    const report = validateBank(bank, { full: false });
    expect(report.errors).toEqual([]);
    expect(report.warnings.join('\n')).toContain('both "voice" fakes');
  });
});
