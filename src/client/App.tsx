import { useCallback, useEffect, useMemo, useState } from 'react';
import { GAME_NAME } from '../shared/game';
import type { PlayState, PublicPuzzle, PuzzleResponse } from '../shared/types';
import { getPuzzle, sendGuess, type ApiResult } from './api';
import { CastBar } from './CastBar';
import { ChatView } from './ChatView';
import { promptLogin } from './effects';
import { GuessBar } from './GuessBar';
import { castColors, isRoundOver, type Notice } from './helpers';
import { HintBanner } from './HintBanner';
import { ResultScreen } from './ResultScreen';
import { LoadingScreen, MessageScreen } from './StatusScreens';

type Game = {
  puzzle: PublicPuzzle;
  play: PlayState;
  username: string | null;
  streak: number;
};

/** loading → ready (playing or result), or one of the two dead ends. */
type Screen =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'no_puzzle'; message: string }
  | { kind: 'ready'; game: Game };

type View = 'chat' | 'result';

const wrongGuessNotice = (guessesLeft: number): Notice => ({
  tone: 'info',
  text:
    guessesLeft === 1
      ? 'Still not it. Last guess, and one more hint.'
      : "Not that one. Here's a hint.",
});

export const App = () => {
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });
  const [view, setView] = useState<View>('chat');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  // Saved progress comes back with the puzzle, so a refresh lands where the player left off.
  const applyPuzzle = useCallback((res: ApiResult<PuzzleResponse>) => {
    if (!res.ok) {
      setScreen({ kind: 'error', message: res.error.message });
      return;
    }
    const data = res.data;
    if (data.type === 'no_puzzle') {
      setScreen({ kind: 'no_puzzle', message: data.message });
      return;
    }
    setScreen({
      kind: 'ready',
      game: {
        puzzle: data.puzzle,
        play: data.play,
        username: data.username,
        streak: data.streak,
      },
    });
    setSelectedId(null);
    setNotice(null);
    setView(isRoundOver(data.play.status) ? 'result' : 'chat');
  }, []);

  useEffect(() => {
    let live = true;
    void getPuzzle().then((res) => {
      if (live) applyPuzzle(res);
    });
    return () => {
      live = false;
    };
  }, [applyPuzzle]);

  const reload = useCallback(() => {
    setScreen({ kind: 'loading' });
    void getPuzzle().then(applyPuzzle);
  }, [applyPuzzle]);

  useEffect(() => {
    if (selectedId === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId]);

  const cast = screen.kind === 'ready' ? screen.game.puzzle.cast : null;
  const colors = useMemo(() => castColors(cast ?? []), [cast]);

  const onSelect = (messageId: string) => {
    setNotice(null);
    setSelectedId((prev) => (prev === messageId ? null : messageId));
  };

  const onConfirm = async () => {
    if (screen.kind !== 'ready' || selectedId === null || pending) return;
    setPending(true);
    setNotice(null);
    const res = await sendGuess(selectedId);
    setPending(false);

    if (!res.ok) {
      const { code, message } = res.error;
      if (code === 'round_over') {
        // Finished in another tab. Pull the saved result.
        void getPuzzle().then(applyPuzzle);
        return;
      }
      if (code === 'already_guessed' || code === 'invalid_message') {
        setSelectedId(null);
      }
      setNotice({
        tone: 'error',
        text:
          code === 'not_logged_in'
            ? 'Log in to Reddit to make a guess.'
            : message,
      });
      return;
    }

    const { play, streak } = res.data;
    setScreen((prev) =>
      prev.kind === 'ready'
        ? { kind: 'ready', game: { ...prev.game, play, streak } }
        : prev
    );
    setSelectedId(null);
    if (!isRoundOver(play.status))
      setNotice(wrongGuessNotice(play.guessesLeft));
  };

  if (screen.kind === 'loading') return <LoadingScreen />;

  if (screen.kind === 'error') {
    return (
      <MessageScreen
        emoji="📵"
        title="Couldn't load today's chat"
        body={screen.message}
        action={{ label: 'Try again', onClick: reload }}
      />
    );
  }

  if (screen.kind === 'no_puzzle') {
    return (
      <MessageScreen
        emoji="🗓️"
        title={screen.message || 'New puzzle tomorrow!'}
        body="Today's chat isn't ready yet. Check back after 00:00 UTC."
      />
    );
  }

  const { puzzle, play, username, streak } = screen.game;
  const over = isRoundOver(play.status);

  if (over && view === 'result') {
    return (
      <ResultScreen
        puzzle={puzzle}
        play={play}
        streak={streak}
        colors={colors}
        onViewChat={() => setView('chat')}
      />
    );
  }

  const selected =
    selectedId === null
      ? undefined
      : puzzle.messages.find((m) => m.id === selectedId);
  const selectedName =
    selected === undefined
      ? null
      : (puzzle.cast.find((c) => c.id === selected.from)?.name ??
        selected.from);

  return (
    <div className="flex h-full flex-col bg-app">
      <header className="border-b border-line bg-surface pt-2.5">
        <div className="flex items-center justify-between gap-3 px-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
            🕵️ {GAME_NAME}
          </p>
          <span className="text-xs font-semibold text-muted">
            #{puzzle.number}
          </span>
        </div>
        <h1 className="truncate px-4 pb-2 text-lg font-extrabold leading-tight">
          {puzzle.title}
        </h1>
        <CastBar cast={puzzle.cast} colors={colors} />
      </header>

      <ChatView
        puzzle={puzzle}
        play={play}
        selectedId={selectedId}
        colors={colors}
        interactive={!over && !pending}
        onSelect={onSelect}
      />

      {!over && <HintBanner hints={play.hints} />}

      <GuessBar
        play={play}
        loggedIn={username !== null}
        selectedName={selectedName}
        pending={pending}
        notice={notice}
        onCancel={() => setSelectedId(null)}
        onConfirm={() => void onConfirm()}
        onLogin={promptLogin}
        onShowResult={() => setView('result')}
      />
    </div>
  );
};
