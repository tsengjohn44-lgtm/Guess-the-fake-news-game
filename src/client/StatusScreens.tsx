import { GAME_NAME } from '../shared/game';

const SKELETON_WIDTHS = ['w-2/3', 'w-1/2', 'w-3/4', 'w-2/5', 'w-3/5', 'w-1/2'];

/** Shown while GET /api/puzzle is in flight. */
export const LoadingScreen = () => (
  <div className="flex h-full flex-col bg-app" aria-busy="true">
    <header className="border-b border-line bg-surface px-4 pb-3 pt-3">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
        🕵️ {GAME_NAME}
      </p>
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
          <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-bubble" />
          <div className={`h-10 animate-pulse rounded-2xl bg-bubble ${w}`} />
        </div>
      ))}
    </div>
    <p
      className="border-t border-line bg-surface px-4 py-4 text-center text-sm text-muted"
      role="status"
    >
      Loading today&rsquo;s chat…
    </p>
  </div>
);

type MessageScreenProps = {
  emoji: string;
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
};

/** Full-screen message: errors and "new puzzle tomorrow". */
export const MessageScreen = ({
  emoji,
  title,
  body,
  action,
}: MessageScreenProps) => (
  <div className="flex h-full flex-col items-center justify-center gap-3 bg-app px-8 text-center">
    <div className="text-5xl" aria-hidden="true">
      {emoji}
    </div>
    <h1 className="text-xl font-extrabold">{title}</h1>
    <p className="max-w-xs text-sm text-muted">{body}</p>
    {action !== undefined && (
      <button
        type="button"
        onClick={action.onClick}
        className="mt-2 h-11 cursor-pointer rounded-full bg-accent px-6 text-[15px] font-bold text-accent-ink active:opacity-80"
      >
        {action.label}
      </button>
    )}
  </div>
);
