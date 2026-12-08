import { Spinner } from './Spinner';

/** Placeholder rows while a result panel loads. */
export const PanelSkeleton = ({
  rows,
  label,
}: {
  rows: number;
  label: string;
}) => (
  <div aria-busy="true">
    <p className="flex items-center gap-2 text-sm text-muted" role="status">
      <Spinner /> {label}
    </p>
    <div className="mt-3 space-y-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-11 rounded-xl" />
      ))}
    </div>
  </div>
);

/** A panel that failed to load, with a retry. The rest of the screen keeps working. */
export const PanelError = ({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) => (
  <div
    className="animate-rise rounded-2xl border border-line bg-surface p-5 text-center"
    role="alert"
  >
    <div className="text-3xl" aria-hidden="true">
      😵‍💫
    </div>
    <p className="mt-2 font-bold">{title}</p>
    <p className="mt-1 text-sm text-muted">{message}</p>
    <button
      type="button"
      onClick={onRetry}
      className="mt-3 h-10 cursor-pointer rounded-full border border-line px-5 text-sm font-semibold active:bg-chat"
    >
      Try again
    </button>
  </div>
);
