import type { ReactNode } from 'react';
import { MAX_GUESSES } from '../shared/game';
import type { PlayState } from '../shared/types';
import { isRoundOver, type Notice } from './helpers';
import { Spinner } from './Spinner';

type GuessBarProps = {
  play: PlayState;
  loggedIn: boolean;
  /** Sender name of the tapped message, or null if nothing is tapped. */
  selectedName: string | null;
  pending: boolean;
  notice: Notice | null;
  /** True while the chat is still playing in. */
  playingIn: boolean;
  onSkip: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  onLogin: () => void;
  onShowResult: () => void;
};

const Pips = ({ left }: { left: number }) => (
  <div
    className="flex shrink-0 items-center gap-1.5"
    role="img"
    aria-label={`${left} of ${MAX_GUESSES} guesses left`}
  >
    <span className="mr-0.5 text-xs font-semibold text-muted">{left} left</span>
    {Array.from({ length: MAX_GUESSES }, (_, i) => (
      <span
        key={i}
        className={`h-2.5 w-2.5 rounded-full ${
          i < left ? 'bg-accent' : 'border-2 border-line'
        }`}
      />
    ))}
  </div>
);

const primary =
  'h-11 cursor-pointer rounded-full bg-accent px-5 text-[15px] font-bold text-accent-ink transition-opacity active:opacity-80 disabled:cursor-default disabled:opacity-60';
const secondary =
  'h-11 cursor-pointer rounded-full border border-line bg-surface px-5 text-[15px] font-semibold text-ink active:bg-chat';

/** Bottom bar: guesses left, what to do next, and Accuse / Cancel. */
export const GuessBar = ({
  play,
  loggedIn,
  selectedName,
  pending,
  notice,
  playingIn,
  onSkip,
  onCancel,
  onConfirm,
  onLogin,
  onShowResult,
}: GuessBarProps) => {
  const shell =
    'border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]';

  if (isRoundOver(play.status)) {
    const found = play.status === 'found';
    return (
      <footer className={shell}>
        <div className="flex animate-rise items-center justify-between gap-3 [animation-delay:700ms]">
          <p className="min-w-0 text-sm font-semibold">
            {found
              ? `✅ Found it on guess ${play.guesses.length}`
              : '❌ The fake got away'}
          </p>
          <button type="button" onClick={onShowResult} className={primary}>
            See result
          </button>
        </div>
      </footer>
    );
  }

  if (playingIn) {
    return (
      <footer className={shell}>
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-muted" role="status">
            The group chat is loading in…
          </p>
          <button
            type="button"
            onClick={onSkip}
            className={`${secondary} h-9 shrink-0 px-4 text-sm`}
          >
            Show all ⏭
          </button>
        </div>
      </footer>
    );
  }

  let prompt: ReactNode;
  if (selectedName !== null) {
    prompt = (
      <>
        Accuse <span className="font-bold">{selectedName}</span>&rsquo;s
        message?
      </>
    );
  } else if (!loggedIn) {
    prompt = 'Log in to Reddit to make your guesses.';
  } else {
    prompt = 'Tap the message you think is fake.';
  }

  return (
    <footer className={shell}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm" aria-live="polite">
          {prompt}
        </p>
        <Pips left={play.guessesLeft} />
      </div>

      {notice !== null && (
        <p
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`mt-1.5 text-sm font-semibold ${
            notice.tone === 'error' ? 'text-fake' : 'text-muted'
          }`}
        >
          {notice.text}
        </p>
      )}

      {selectedName !== null && (
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className={`${secondary} flex-1`}
          >
            Cancel
          </button>
          {loggedIn ? (
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending}
              className={`${primary} flex flex-[2] items-center justify-center gap-2`}
            >
              {pending ? (
                <>
                  <Spinner /> Checking…
                </>
              ) : (
                'Accuse 🕵️'
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogin}
              className={`${primary} flex-[2]`}
            >
              Log in to accuse
            </button>
          )}
        </div>
      )}

      {selectedName === null && !loggedIn && (
        <button
          type="button"
          onClick={onLogin}
          className={`${primary} mt-2.5 w-full`}
        >
          Log in to play
        </button>
      )}
    </footer>
  );
};
