import { useEffect, useState } from 'react';
import { buildShareText, GAME_NAME, MAX_GUESSES } from '../shared/game';
import type { PlayState, PublicPuzzle } from '../shared/types';
import { Avatar } from './Avatar';
import { copyText, toast } from './effects';
import {
  FAKE_TYPE_LABEL,
  formatSolveTime,
  guessMarks,
  UNKNOWN_COLOR,
} from './helpers';

type ResultScreenProps = {
  puzzle: PublicPuzzle;
  play: PlayState;
  streak: number;
  colors: ReadonlyMap<string, string>;
  onViewChat: () => void;
};

type CopyState = 'idle' | 'copied' | 'failed';

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl border border-line bg-surface px-2 py-3 text-center">
    <dt className="text-[11px] font-bold uppercase tracking-wider text-muted">
      {label}
    </dt>
    <dd className="mt-0.5 text-xl font-extrabold tabular-nums">{value}</dd>
  </div>
);

/** End of round: result, the fake and why, score, streak and spoiler-free share text. */
export const ResultScreen = ({
  puzzle,
  play,
  streak,
  colors,
  onViewChat,
}: ResultScreenProps) => {
  const [copy, setCopy] = useState<CopyState>('idle');
  const found = play.status === 'found';
  const reveal = play.reveal;
  const fake =
    reveal === null
      ? undefined
      : puzzle.messages.find((m) => m.id === reveal.fakeId);
  const sender =
    fake === undefined
      ? undefined
      : puzzle.cast.find((c) => c.id === fake.from);
  const color =
    fake === undefined
      ? UNKNOWN_COLOR
      : (colors.get(fake.from) ?? UNKNOWN_COLOR);
  const shareText = buildShareText(puzzle.number, play, streak);

  useEffect(() => {
    if (copy !== 'copied') return;
    const t = setTimeout(() => setCopy('idle'), 2500);
    return () => clearTimeout(t);
  }, [copy]);

  const onCopy = async () => {
    if (shareText === null) return;
    const ok = await copyText(shareText);
    setCopy(ok ? 'copied' : 'failed');
    if (ok) toast('Result copied. Paste it in the comments!');
  };

  return (
    <div className="flex h-full flex-col bg-app">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
            🕵️ {GAME_NAME}
          </p>
          <p className="truncate text-sm font-semibold">{puzzle.title}</p>
        </div>
        <span className="shrink-0 text-xs font-semibold text-muted">
          #{puzzle.number}
        </span>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-6">
        <div className="mx-auto max-w-md">
          <section className="text-center">
            <div className="animate-pop text-5xl" aria-hidden="true">
              {found ? '🕵️' : '🫥'}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold">
              {found ? 'You spotted the fake!' : 'The fake got away'}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {found
                ? `Found it on guess ${play.guesses.length} of ${MAX_GUESSES}.`
                : `All ${MAX_GUESSES} guesses used. Here's the one you were after.`}
            </p>
            <p
              className="mt-3 text-2xl tracking-[0.2em]"
              aria-label={
                found
                  ? `${play.guesses.length - 1} wrong, then found`
                  : `${MAX_GUESSES} wrong guesses`
              }
            >
              {guessMarks(play)}
            </p>
          </section>

          <dl className="mt-5 grid grid-cols-3 gap-2">
            <Stat label="Score" value={`${play.score ?? 0}/3`} />
            <Stat label="Time" value={formatSolveTime(play.solveMs)} />
            <Stat label="Streak" value={`🔥 ${streak}`} />
          </dl>

          {reveal !== null && (
            <section className="mt-5 rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  The fake
                </h2>
                <span className="rounded-full bg-fake-soft px-2.5 py-0.5 text-xs font-bold text-fake">
                  {FAKE_TYPE_LABEL[reveal.fakeType]}
                </span>
              </div>
              {fake !== undefined && (
                <div className="mt-3 flex items-start gap-2">
                  <Avatar emoji={sender?.avatar ?? '❔'} color={color} />
                  <div className="min-w-0 flex-1">
                    <p
                      className="mb-0.5 ml-1 text-xs font-bold"
                      style={{ color }}
                    >
                      {sender?.name ?? fake.from}
                      <span className="font-normal text-muted">
                        {' '}
                        · {fake.time}
                      </span>
                    </p>
                    <p className="inline-block max-w-full rounded-2xl rounded-tl-md border border-fake bg-fake-soft px-3 py-1.5 text-[15px] leading-snug break-words">
                      {fake.text}
                    </p>
                  </div>
                </div>
              )}
              <p className="mt-3 text-[15px] leading-relaxed">
                {reveal.explanation}
              </p>
            </section>
          )}

          {shareText !== null && (
            <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Share your result
              </h2>
              <pre className="mt-2 select-all whitespace-pre-wrap rounded-xl bg-chat p-3 font-sans text-sm leading-relaxed">
                {shareText}
              </pre>
              <button
                type="button"
                onClick={() => void onCopy()}
                className="mt-3 h-11 w-full cursor-pointer rounded-full bg-accent text-[15px] font-bold text-accent-ink active:opacity-80"
              >
                {copy === 'copied' ? 'Copied ✓' : 'Copy result'}
              </button>
              <p
                className="mt-2 text-center text-xs text-muted"
                role={copy === 'failed' ? 'alert' : undefined}
              >
                {copy === 'failed'
                  ? "Couldn't copy here. Press and hold the text above to copy it."
                  : 'No spoilers. Paste it in the comments.'}
              </p>
            </section>
          )}

          <button
            type="button"
            onClick={onViewChat}
            className="mt-4 h-11 w-full cursor-pointer rounded-full border border-line bg-surface text-[15px] font-semibold active:bg-chat"
          >
            See the chat again
          </button>

          <p className="mt-6 text-center text-xs text-muted">
            A new chat drops every day at 00:00 UTC.
          </p>
        </div>
      </main>
    </div>
  );
};
