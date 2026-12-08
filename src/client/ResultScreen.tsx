import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  buildShareText,
  GAME_NAME,
  MAX_GUESSES,
  utcDate,
} from '../shared/game';
import type { PlayState, PublicPuzzle } from '../shared/types';
import { Avatar } from './Avatar';
import { copyText, toast } from './effects';
import {
  dayLabel,
  FAKE_TYPE_LABEL,
  formatSolveTime,
  guessMarks,
  OUTCOME_PHRASE,
  outcomeOf,
  UNKNOWN_COLOR,
} from './helpers';
import { LeaderboardPanel } from './LeaderboardPanel';
import { StatsPanel } from './StatsPanel';
import { useBoards, type Boards } from './useBoards';

type ResultScreenProps = {
  puzzle: PublicPuzzle;
  play: PlayState;
  streak: number;
  colors: ReadonlyMap<string, string>;
  onViewChat: () => void;
};

type CopyState = 'idle' | 'copied' | 'failed';

type Tab = 'result' | 'leaderboard' | 'stats';

const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'result', label: 'Result' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'stats', label: 'Stats' },
];

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl border border-line bg-surface px-2 py-3 text-center">
    <dt className="text-[11px] font-bold uppercase tracking-wider text-muted">
      {label}
    </dt>
    <dd className="mt-0.5 text-xl font-extrabold tabular-nums">{value}</dd>
  </div>
);

/** End of round: the result, today's leaderboard and how everyone did. */
export const ResultScreen = ({
  puzzle,
  play,
  streak,
  colors,
  onViewChat,
}: ResultScreenProps) => {
  const [tab, setTab] = useState<Tab>('result');
  const boards = useBoards();
  const tabRefs = useRef(new Map<Tab, HTMLButtonElement>());
  const day = dayLabel(puzzle.date, utcDate());

  // Arrow keys move between tabs, as in any tab list.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = (i + 1) % TABS.length;
    if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = TABS.length - 1;
    const target = next === null ? undefined : TABS[next];
    if (target === undefined) return;
    e.preventDefault();
    setTab(target.id);
    tabRefs.current.get(target.id)?.focus();
  };

  return (
    <div className="flex h-full flex-col bg-app">
      <header className="border-b border-line bg-surface pt-2.5">
        <div className="flex items-center justify-between gap-3 px-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
              🕵️ {GAME_NAME}
            </p>
            <p className="truncate text-sm font-semibold">{puzzle.title}</p>
          </div>
          <span className="shrink-0 text-xs font-semibold text-muted">
            #{puzzle.number}
          </span>
        </div>
        <div
          role="tablist"
          aria-label="Round results"
          className="mt-2 flex px-2"
          onKeyDown={onTabKey}
        >
          {TABS.map((t) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  if (el === null) tabRefs.current.delete(t.id);
                  else tabRefs.current.set(t.id, el);
                }}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={active}
                aria-controls={`panel-${t.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(t.id)}
                className={`relative h-10 flex-1 cursor-pointer text-sm font-semibold transition-colors ${
                  active ? 'text-ink' : 'text-muted'
                }`}
              >
                {t.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-4 bottom-0 h-[3px] rounded-full transition-colors ${
                    active ? 'bg-accent' : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-5">
        <div
          key={tab}
          role="tabpanel"
          id={`panel-${tab}`}
          aria-labelledby={`tab-${tab}`}
          className="mx-auto max-w-md animate-rise"
        >
          {tab === 'result' && (
            <ResultTab
              puzzle={puzzle}
              play={play}
              streak={streak}
              colors={colors}
              boards={boards}
              day={day}
              onOpenTab={setTab}
              onViewChat={onViewChat}
            />
          )}
          {tab === 'leaderboard' && (
            <LeaderboardPanel
              state={boards.leaderboard}
              day={day}
              onRetry={boards.retryLeaderboard}
            />
          )}
          {tab === 'stats' && (
            <StatsPanel
              state={boards.stats}
              mine={outcomeOf(play)}
              onRetry={boards.retryStats}
            />
          )}

          <p className="mt-6 text-center text-xs text-muted">
            A new chat drops every day at 00:00 UTC.
          </p>
        </div>
      </main>
    </div>
  );
};

type ResultTabProps = Omit<ResultScreenProps, 'onViewChat'> & {
  boards: Boards;
  day: string;
  onOpenTab: (tab: Tab) => void;
  onViewChat: () => void;
};

const ResultTab = ({
  puzzle,
  play,
  streak,
  colors,
  boards,
  day,
  onOpenTab,
  onViewChat,
}: ResultTabProps) => {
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
    <>
      <section className="text-center">
        <div className="animate-pop text-5xl" aria-hidden="true">
          {found ? '🕵️' : '🫥'}
        </div>
        <h1 className="mt-2 animate-rise text-2xl font-extrabold [animation-delay:80ms]">
          {found ? 'You spotted the fake!' : 'The fake got away'}
        </h1>
        <p className="mt-1 animate-rise text-sm text-muted [animation-delay:140ms]">
          {found
            ? `Found it on guess ${play.guesses.length} of ${MAX_GUESSES}.`
            : `All ${MAX_GUESSES} guesses used. Here's the one you were after.`}
        </p>
        <p
          className="mt-3 animate-rise text-2xl tracking-[0.2em] [animation-delay:200ms]"
          aria-label={
            found
              ? `${play.guesses.length - 1} wrong, then found`
              : `${MAX_GUESSES} wrong guesses`
          }
        >
          {guessMarks(play)}
        </p>
      </section>

      <dl className="mt-5 grid animate-rise grid-cols-3 gap-2 [animation-delay:260ms]">
        <Stat label="Score" value={`${play.score ?? 0}/3`} />
        <Stat label="Time" value={formatSolveTime(play.solveMs)} />
        <Stat label="Streak" value={`🔥 ${streak}`} />
      </dl>

      <BoardsSummary
        play={play}
        boards={boards}
        day={day}
        onOpenTab={onOpenTab}
      />

      {reveal !== null && (
        <section className="mt-4 animate-rise rounded-2xl border border-line bg-surface p-4 [animation-delay:380ms]">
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
                <p className="mb-0.5 ml-1 text-xs font-bold" style={{ color }}>
                  {sender?.name ?? fake.from}
                  <span className="font-normal text-muted"> · {fake.time}</span>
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
        <section className="mt-4 animate-rise rounded-2xl border border-line bg-surface p-4 [animation-delay:440ms]">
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
    </>
  );
};

type BoardsSummaryProps = {
  play: PlayState;
  boards: Boards;
  day: string;
  onOpenTab: (tab: Tab) => void;
};

const summaryRow =
  'flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left active:bg-chat';

/** Two tappable lines: your rank and how many people did as well as you. */
const BoardsSummary = ({
  play,
  boards,
  day,
  onOpenTab,
}: BoardsSummaryProps) => {
  const { leaderboard, stats } = boards;
  const mine = outcomeOf(play);

  let rank: string;
  if (leaderboard.status === 'loading') rank = 'Loading your rank…';
  else if (leaderboard.status === 'error')
    rank = "Couldn't load the leaderboard";
  else if (leaderboard.data.me === null) rank = 'Not on the leaderboard yet';
  else
    rank = `#${leaderboard.data.me.rank} of ${leaderboard.data.totalPlayers} ${day}`;

  let crowd: string;
  if (stats.status === 'loading') crowd = 'Loading the stats…';
  else if (stats.status === 'error') crowd = "Couldn't load the stats";
  else if (mine === null || stats.data.totalPlayers === 0)
    crowd = 'See how everyone did';
  else if (stats.data.totalPlayers === 1)
    crowd = 'You’re the first to finish. Check back later';
  else
    crowd = `${stats.data.percents[mine]}% of players ${OUTCOME_PHRASE[mine]}${
      mine === 'missed' ? ' either' : ', like you'
    }`;

  return (
    <div className="mt-4 animate-rise divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface [animation-delay:320ms]">
      <button
        type="button"
        onClick={() => onOpenTab('leaderboard')}
        className={summaryRow}
      >
        <span className="text-xl" aria-hidden="true">
          🏆
        </span>
        <span
          className={`min-w-0 flex-1 text-sm font-semibold ${
            leaderboard.status === 'ready' ? '' : 'text-muted'
          }`}
        >
          {rank}
        </span>
        <span className="text-muted" aria-hidden="true">
          ›
        </span>
      </button>
      <button
        type="button"
        onClick={() => onOpenTab('stats')}
        className={summaryRow}
      >
        <span className="text-xl" aria-hidden="true">
          📊
        </span>
        <span
          className={`min-w-0 flex-1 text-sm font-semibold ${
            stats.status === 'ready' ? '' : 'text-muted'
          }`}
        >
          {crowd}
        </span>
        <span className="text-muted" aria-hidden="true">
          ›
        </span>
      </button>
    </div>
  );
};
