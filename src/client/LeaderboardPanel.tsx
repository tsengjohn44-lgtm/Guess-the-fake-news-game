import type { LeaderboardEntry, LeaderboardResponse } from '../shared/types';
import { formatSolveTime, type Loadable } from './helpers';
import { PanelError, PanelSkeleton } from './Panel';

type LeaderboardPanelProps = {
  state: Loadable<LeaderboardResponse>;
  /** "today", or a short date for an older post. */
  day: string;
  onRetry: () => void;
};

const MEDALS = ['🥇', '🥈', '🥉'];

const sameEntry = (a: LeaderboardEntry, b: LeaderboardEntry) =>
  a.rank === b.rank && a.username === b.username;

const Row = ({ entry, isMe }: { entry: LeaderboardEntry; isMe: boolean }) => (
  <li
    className={`flex items-center gap-2.5 border-b border-line px-3 py-2.5 last:border-b-0 ${
      isMe ? 'bg-accent-soft' : ''
    }`}
    aria-current={isMe ? 'true' : undefined}
  >
    <span
      className={`w-7 shrink-0 text-center font-bold tabular-nums ${
        entry.rank <= MEDALS.length ? 'text-xl leading-none' : 'text-sm'
      }`}
    >
      {MEDALS[entry.rank - 1] ?? entry.rank}
    </span>
    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
      u/{entry.username}
    </span>
    {isMe && (
      <span className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-ink">
        You
      </span>
    )}
    <span className="w-11 shrink-0 text-right text-sm font-bold tabular-nums">
      {entry.score} pt{entry.score === 1 ? '' : 's'}
    </span>
    <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted">
      {formatSolveTime(entry.solveMs)}
    </span>
  </li>
);

/** Today's top 10, with the player's own row pinned below if they're outside it. */
export const LeaderboardPanel = ({
  state,
  day,
  onRetry,
}: LeaderboardPanelProps) => {
  if (state.status === 'loading') {
    return <PanelSkeleton rows={6} label="Loading the leaderboard…" />;
  }
  if (state.status === 'error') {
    return (
      <PanelError
        title="Couldn't load the leaderboard"
        message={state.message}
        onRetry={onRetry}
      />
    );
  }

  const { top, me, totalPlayers } = state.data;
  const meInTop = me !== null && top.some((e) => sameEntry(e, me));

  return (
    <section aria-labelledby="leaderboard-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id="leaderboard-title"
          className="text-[11px] font-bold uppercase tracking-wider text-muted"
        >
          {day === 'today' ? 'Today’s top 10' : `Top 10 · ${day}`}
        </h2>
        <p className="text-xs text-muted">
          {totalPlayers} {totalPlayers === 1 ? 'player' : 'players'}
        </p>
      </div>

      {top.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-line bg-surface p-5 text-center text-sm text-muted">
          Nobody has finished yet. Check back soon.
        </p>
      ) : (
        <ol className="mt-2 animate-rise overflow-hidden rounded-2xl border border-line bg-surface">
          {top.map((e) => (
            <Row
              key={`${e.rank}-${e.username}`}
              entry={e}
              isMe={me !== null && sameEntry(e, me)}
            />
          ))}
        </ol>
      )}

      {me !== null && !meInTop && (
        <>
          <p className="py-1 text-center text-muted" aria-hidden="true">
            ⋯
          </p>
          <ol className="animate-rise overflow-hidden rounded-2xl border border-line bg-surface">
            <Row entry={me} isMe />
          </ol>
        </>
      )}

      {totalPlayers === 1 && meInTop && (
        <p className="mt-3 text-center text-sm font-semibold">
          🎉 You&rsquo;re the first to finish{' '}
          {day === 'today' ? 'today' : 'this one'}!
        </p>
      )}

      <p className="mt-4 text-center text-xs text-muted">
        Higher score wins. Ties go to the faster solve.
      </p>
    </section>
  );
};
