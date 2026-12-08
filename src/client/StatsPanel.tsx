import type { Outcome, StatsResponse } from '../shared/types';
import { OUTCOME_ROWS, type Loadable } from './helpers';
import { PanelError, PanelSkeleton } from './Panel';

type StatsPanelProps = {
  state: Loadable<StatsResponse>;
  /** The player's own outcome, highlighted. */
  mine: Outcome | null;
  onRetry: () => void;
};

/** How everyone did today: % who found it on guess 1, 2, 3, or never. */
export const StatsPanel = ({ state, mine, onRetry }: StatsPanelProps) => {
  if (state.status === 'loading') {
    return <PanelSkeleton rows={4} label="Loading the stats…" />;
  }
  if (state.status === 'error') {
    return (
      <PanelError
        title="Couldn't load the stats"
        message={state.message}
        onRetry={onRetry}
      />
    );
  }

  const { totalPlayers, counts, percents } = state.data;

  return (
    <section aria-labelledby="stats-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id="stats-title"
          className="text-[11px] font-bold uppercase tracking-wider text-muted"
        >
          How everyone did
        </h2>
        <p className="text-xs text-muted">
          {totalPlayers} {totalPlayers === 1 ? 'player' : 'players'} finished
        </p>
      </div>

      {totalPlayers === 0 ? (
        <p className="mt-3 rounded-2xl border border-line bg-surface p-5 text-center text-sm text-muted">
          Nobody has finished yet. Check back soon.
        </p>
      ) : (
        <ul className="mt-3 space-y-3 rounded-2xl border border-line bg-surface p-4">
          {OUTCOME_ROWS.map((row, i) => {
            const pct = percents[row.outcome];
            const isMine = row.outcome === mine;
            return (
              <li
                key={row.outcome}
                aria-label={`${row.label}: ${pct}% (${counts[row.outcome]} players)${isMine ? ', you' : ''}`}
              >
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="w-12 shrink-0 text-xs tracking-tight"
                    >
                      {row.marks}
                    </span>
                    <span className="font-semibold">{row.label}</span>
                    {isMine && (
                      <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-ink">
                        You
                      </span>
                    )}
                  </span>
                  <span className="font-bold tabular-nums">{pct}%</span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-chat">
                  <div
                    className={`h-full origin-left animate-grow rounded-full ${
                      isMine ? 'bg-accent' : 'bg-muted/45'
                    } ${GROW_DELAYS[i] ?? ''}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 text-center text-xs text-muted">
        Only finished rounds count. Numbers update as people play.
      </p>
    </section>
  );
};

const GROW_DELAYS = [
  '',
  '[animation-delay:80ms]',
  '[animation-delay:160ms]',
  '[animation-delay:240ms]',
];
