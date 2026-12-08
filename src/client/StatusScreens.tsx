import { useEffect, useState, type ReactNode } from 'react';
import { GAME_NAME } from '../shared/game';
import { formatCountdown, msUntilNextUtcMidnight } from './helpers';
import { Spinner } from './Spinner';

const SKELETON_WIDTHS = ['w-2/3', 'w-1/2', 'w-3/4', 'w-2/5', 'w-3/5', 'w-1/2'];
const SLOW_AFTER_MS = 8000;

const Brand = () => (
  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
    🕵️ {GAME_NAME}
  </p>
);

const primaryButton =
  'flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-accent px-6 text-[15px] font-bold text-accent-ink active:opacity-80';

/** Shown while GET /api/puzzle is in flight. After a while it offers a retry. */
export const LoadingScreen = ({ onRetry }: { onRetry: () => void }) => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="flex h-full flex-col bg-app" aria-busy="true">
      <header className="border-b border-line bg-surface px-4 pb-3 pt-3">
        <Brand />
        <div className="mt-1.5 h-5 w-44 animate-pulse rounded bg-chat" />
        <div className="mt-3 flex gap-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-9 w-20 animate-pulse rounded-full bg-chat"
            />
          ))}
        </div>
      </header>
      <div className="flex-1 overflow-hidden bg-chat px-3 pt-4">
        {SKELETON_WIDTHS.map((w, i) => (
          <div key={i} className="mt-3 flex items-start gap-2">
            <div className="skeleton h-8 w-8 shrink-0 rounded-full" />
            <div className={`skeleton h-10 rounded-2xl ${w}`} />
          </div>
        ))}
      </div>
      <div className="border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {slow ? (
          <div
            className="flex animate-rise items-center justify-between gap-3"
            role="status"
          >
            <p className="min-w-0 text-sm text-muted">
              Still loading. Reddit might be slow right now.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="h-9 shrink-0 cursor-pointer rounded-full border border-line px-4 text-sm font-semibold"
            >
              Try again
            </button>
          </div>
        ) : (
          <p
            className="flex h-9 items-center justify-center gap-2 text-sm text-muted"
            role="status"
          >
            <Spinner /> Loading today&rsquo;s chat…
          </p>
        )}
      </div>
    </div>
  );
};

type MessageScreenProps = {
  emoji: string;
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
  children?: ReactNode;
};

/** Full-screen message: errors and "new puzzle tomorrow". */
export const MessageScreen = ({
  emoji,
  title,
  body,
  action,
  children,
}: MessageScreenProps) => (
  <div className="flex h-full flex-col bg-app">
    <header className="border-b border-line bg-surface px-4 py-3">
      <Brand />
    </header>
    <main className="flex flex-1 animate-rise flex-col items-center justify-center gap-3 px-8 text-center">
      <div className="animate-pop text-5xl" aria-hidden="true">
        {emoji}
      </div>
      <h1 className="text-xl font-extrabold">{title}</h1>
      <p className="max-w-xs text-sm text-muted">{body}</p>
      {children}
      {action !== undefined && (
        <button
          type="button"
          onClick={action.onClick}
          className={`${primaryButton} mt-2`}
        >
          {action.label}
        </button>
      )}
    </main>
  </div>
);

/** "Next chat in 3h 12m", counting down to 00:00 UTC. */
export const NextChatCountdown = () => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  return (
    <p className="mt-1 rounded-full border border-line bg-surface px-4 py-1.5 text-sm font-semibold tabular-nums">
      ⏳ Next chat in {formatCountdown(msUntilNextUtcMidnight(new Date(now)))}
    </p>
  );
};
