import { useState } from 'react';
import { GAME_NAME } from '../shared/game';
import type { PlayState, PublicPuzzle } from '../shared/types';
import { CastBar } from './CastBar';
import { ChatView } from './ChatView';
import { prefersReducedMotion } from './effects';
import { GuessBar } from './GuessBar';
import { isRoundOver, type Notice } from './helpers';
import { HintBanner } from './HintBanner';
import { usePlayback } from './usePlayback';

type PlayScreenProps = {
  puzzle: PublicPuzzle;
  play: PlayState;
  loggedIn: boolean;
  colors: ReadonlyMap<string, string>;
  selectedId: string | null;
  pending: boolean;
  notice: Notice | null;
  /** True right after a guess ended the round: play the reveal effects once. */
  celebrate: boolean;
  onSelect: (messageId: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  onLogin: () => void;
  onShowResult: () => void;
};

/** The chat screen: header with cast, the chat, hints and the guess bar. */
export const PlayScreen = ({
  puzzle,
  play,
  loggedIn,
  colors,
  selectedId,
  pending,
  notice,
  celebrate,
  onSelect,
  onCancel,
  onConfirm,
  onLogin,
  onShowResult,
}: PlayScreenProps) => {
  // Play the chat in only on a fresh round. A restored round shows everything at once.
  const [playIn] = useState(
    () => play.status === 'new' && !prefersReducedMotion()
  );
  const playback = usePlayback(puzzle.messages, playIn);
  const over = isRoundOver(play.status);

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
        interactive={!over && !pending && playback.done}
        visibleCount={playback.shown}
        typingFrom={playback.typingFrom}
        celebrate={celebrate}
        onSelect={onSelect}
      />

      {!over && <HintBanner hints={play.hints} />}

      <GuessBar
        play={play}
        loggedIn={loggedIn}
        selectedName={selectedName}
        pending={pending}
        notice={notice}
        playingIn={!playback.done}
        onSkip={playback.skip}
        onCancel={onCancel}
        onConfirm={onConfirm}
        onLogin={onLogin}
        onShowResult={onShowResult}
      />
    </div>
  );
};
