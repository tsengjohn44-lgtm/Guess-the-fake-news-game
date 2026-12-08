import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlayState, PublicPuzzle, PuzzleResponse } from '../shared/types';
import { getPuzzle, sendGuess, type ApiResult } from './api';
import { isOffline, promptLogin } from './effects';
import { castColors, isRoundOver, type Notice } from './helpers';
import { PlayScreen } from './PlayScreen';
import { ResultScreen } from './ResultScreen';
import {
  LoadingScreen,
  MessageScreen,
  NextChatCountdown,
} from './StatusScreens';

type Game = {
  puzzle: PublicPuzzle;
  play: PlayState;
  username: string | null;
  streak: number;
};

/** loading → ready (playing or result), or one of the two dead ends. */
type Screen =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; offline: boolean }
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
  // True right after a guess ended the round, so the reveal plays once.
  const [celebrate, setCelebrate] = useState(false);
  // Bumped on every retry, so the loading screen's "still loading" timer starts over.
  const [attempt, setAttempt] = useState(0);
  // Only the latest puzzle request may update the screen (a retry can overtake a slow one).
  const loadId = useRef(0);

  // Saved progress comes back with the puzzle, so a refresh lands where the player left off.
  const applyPuzzle = useCallback((res: ApiResult<PuzzleResponse>) => {
    if (!res.ok) {
      setScreen({
        kind: 'error',
        message: res.error.message,
        offline: isOffline(),
      });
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
    setCelebrate(false);
    setView(isRoundOver(data.play.status) ? 'result' : 'chat');
  }, []);

  const fetchPuzzle = useCallback(() => {
    const id = ++loadId.current;
    void getPuzzle().then((res) => {
      if (id === loadId.current) applyPuzzle(res);
    });
  }, [applyPuzzle]);

  useEffect(() => {
    fetchPuzzle();
    return () => {
      // Drop the reply if the app unmounts (or StrictMode remounts) first.
      loadId.current += 1;
    };
  }, [fetchPuzzle]);

  const reload = useCallback(() => {
    setScreen({ kind: 'loading' });
    setAttempt((n) => n + 1);
    fetchPuzzle();
  }, [fetchPuzzle]);

  // Offline when it failed: try again by itself once the connection is back.
  const waitingForNetwork = screen.kind === 'error' && screen.offline;
  useEffect(() => {
    if (!waitingForNetwork) return;
    window.addEventListener('online', reload);
    return () => window.removeEventListener('online', reload);
  }, [waitingForNetwork, reload]);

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
        fetchPuzzle();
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
    if (isRoundOver(play.status)) setCelebrate(true);
    else setNotice(wrongGuessNotice(play.guessesLeft));
  };

  if (screen.kind === 'loading')
    return <LoadingScreen key={attempt} onRetry={reload} />;

  if (screen.kind === 'error') {
    return screen.offline ? (
      <MessageScreen
        emoji="📡"
        title="You're offline"
        body="Reconnect and the chat loads by itself, or try again now."
        action={{ label: 'Try again', onClick: reload }}
      />
    ) : (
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
        body="Today's chat isn't ready yet. A new one drops every day at 00:00 UTC."
      >
        <NextChatCountdown />
      </MessageScreen>
    );
  }

  const { puzzle, play, username, streak } = screen.game;

  if (isRoundOver(play.status) && view === 'result') {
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

  return (
    <PlayScreen
      puzzle={puzzle}
      play={play}
      loggedIn={username !== null}
      colors={colors}
      selectedId={selectedId}
      pending={pending}
      notice={notice}
      celebrate={celebrate}
      onSelect={onSelect}
      onCancel={() => setSelectedId(null)}
      onConfirm={() => void onConfirm()}
      onLogin={promptLogin}
      onShowResult={() => {
        setCelebrate(false);
        setView('result');
      }}
    />
  );
};
