import { useEffect, useMemo, useRef } from 'react';
import type {
  Character,
  Message,
  PlayState,
  PublicPuzzle,
} from '../shared/types';
import { Avatar } from './Avatar';
import {
  bubbleState,
  isRoundOver,
  UNKNOWN_COLOR,
  type BubbleState,
} from './helpers';

type ChatViewProps = {
  puzzle: PublicPuzzle;
  play: PlayState;
  selectedId: string | null;
  colors: ReadonlyMap<string, string>;
  /** False while the chat plays in, while a guess is checked, or after the round. */
  interactive: boolean;
  /** How many messages are on screen (less than all while the chat plays in). */
  visibleCount: number;
  /** Sender shown as "typing…", or null. */
  typingFrom: string | null;
  /** True right after this guess ended the round: play the reveal effects. */
  celebrate: boolean;
  onSelect: (messageId: string) => void;
};

/** Scrolls the chat (not the page) so a message is visible. */
const scrollToMessage = (
  container: HTMLElement,
  id: string,
  mode: 'center' | 'nearest'
) => {
  const el = container.querySelector<HTMLElement>(
    `[data-message-id="${CSS.escape(id)}"]`
  );
  if (el === null) return;
  const box = container.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  const pad = 12;
  let delta = 0;
  if (mode === 'center') {
    delta = rect.top - box.top - (box.height - rect.height) / 2;
  } else if (rect.top < box.top + pad) {
    delta = rect.top - box.top - pad;
  } else if (rect.bottom > box.bottom - pad) {
    delta = rect.bottom - box.bottom + pad;
  }
  if (Math.abs(delta) > 1)
    container.scrollBy({ top: delta, behavior: 'smooth' });
};

/** Phone-style group chat. Every bubble except system lines can be accused. */
export const ChatView = ({
  puzzle,
  play,
  selectedId,
  colors,
  interactive,
  visibleCount,
  typingFrom,
  celebrate,
  onSelect,
}: ChatViewProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const cast = useMemo(
    () => new Map(puzzle.cast.map((c) => [c.id, c])),
    [puzzle.cast]
  );
  const fakeId = play.reveal?.fakeId ?? null;
  const over = isRoundOver(play.status);
  const playingIn = visibleCount < puzzle.messages.length;
  const typist = typingFrom === null ? undefined : cast.get(typingFrom);

  // While the chat plays in, keep the newest message in view.
  useEffect(() => {
    const box = scrollRef.current;
    if (!playingIn || box === null) return;
    box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
  }, [playingIn, visibleCount, typingFrom]);

  useEffect(() => {
    if (fakeId !== null && scrollRef.current !== null) {
      scrollToMessage(scrollRef.current, fakeId, 'center');
    }
  }, [fakeId]);

  useEffect(() => {
    if (selectedId !== null && scrollRef.current !== null) {
      scrollToMessage(scrollRef.current, selectedId, 'nearest');
    }
  }, [selectedId]);

  return (
    <div
      ref={scrollRef}
      className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain bg-chat px-3 pb-4 pt-3"
    >
      <p className="mx-auto mb-1 w-fit max-w-full rounded-full bg-surface px-3 py-1 text-center text-xs text-muted shadow-sm">
        {over
          ? 'Round over. The fake is highlighted.'
          : 'One message is fake. Tap it, then hit Accuse.'}
      </p>

      <ol aria-label={`${puzzle.title} group chat`}>
        {puzzle.messages.slice(0, visibleCount).map((m, i) => {
          if (m.leftChat === true) {
            return (
              <li
                key={m.id}
                data-message-id={m.id}
                className="my-3 animate-rise text-center text-xs text-muted"
              >
                {m.text} · {m.time}
              </li>
            );
          }
          const prev = puzzle.messages[i - 1];
          const firstOfGroup =
            prev === undefined ||
            prev.leftChat === true ||
            prev.from !== m.from;
          const sender = cast.get(m.from);
          const color = colors.get(m.from) ?? UNKNOWN_COLOR;
          const state = bubbleState(m.id, play, selectedId);
          return (
            <li
              key={m.id}
              data-message-id={m.id}
              className={`flex animate-rise items-start gap-2 ${firstOfGroup ? 'mt-3' : 'mt-1'}`}
            >
              <div className="w-8 shrink-0">
                {firstOfGroup && (
                  <Avatar emoji={sender?.avatar ?? '❔'} color={color} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                {firstOfGroup && (
                  <p
                    className="mb-0.5 ml-1 text-xs font-bold"
                    style={{ color }}
                  >
                    {sender?.name ?? m.from}
                  </p>
                )}
                <Bubble
                  message={m}
                  senderName={sender?.name ?? m.from}
                  state={state}
                  firstOfGroup={firstOfGroup}
                  interactive={
                    interactive && (state === 'idle' || state === 'selected')
                  }
                  dim={over && state === 'idle'}
                  celebrate={celebrate}
                  onSelect={onSelect}
                />
              </div>
            </li>
          );
        })}
        {typist !== undefined && (
          <TypingIndicator
            who={typist}
            color={colors.get(typist.id) ?? UNKNOWN_COLOR}
          />
        )}
      </ol>
    </div>
  );
};

const DOT_DELAYS = ['', '[animation-delay:150ms]', '[animation-delay:300ms]'];

/** "Maya is typing…" with three bouncing dots. Decorative, so hidden from screen readers. */
const TypingIndicator = ({ who, color }: { who: Character; color: string }) => (
  <li className="mt-3 flex animate-rise items-start gap-2" aria-hidden="true">
    <div className="w-8 shrink-0">
      <Avatar emoji={who.avatar} color={color} />
    </div>
    <div className="min-w-0 flex-1">
      <p className="mb-0.5 ml-1 text-xs text-muted">
        <span className="font-bold" style={{ color }}>
          {who.name}
        </span>{' '}
        is typing…
      </p>
      <div className="inline-flex h-9 items-center gap-1 rounded-2xl rounded-tl-md border border-bubble-line bg-bubble px-3.5">
        {DOT_DELAYS.map((delay, i) => (
          <span
            key={i}
            className={`h-2 w-2 animate-typing rounded-full bg-muted ${delay}`}
          />
        ))}
      </div>
    </div>
  </li>
);

// Emoji that fly out of the fake when the player finds it. Each class sets the
// particle's direction for the `burst` keyframes in index.css.
const BURST = [
  { emoji: '🎉', dir: '[--dx:96px] [--dy:-6px]' },
  { emoji: '✨', dir: '[--dx:58px] [--dy:-44px]' },
  { emoji: '🕵️', dir: '[--dx:0px] [--dy:-58px]' },
  { emoji: '⭐', dir: '[--dx:-58px] [--dy:-44px]' },
  { emoji: '🎉', dir: '[--dx:-96px] [--dy:-6px]' },
  { emoji: '✨', dir: '[--dx:-58px] [--dy:40px]' },
  { emoji: '💥', dir: '[--dx:0px] [--dy:52px]' },
  { emoji: '⭐', dir: '[--dx:58px] [--dy:40px]' },
];

type BubbleProps = {
  message: Message;
  senderName: string;
  state: BubbleState;
  firstOfGroup: boolean;
  interactive: boolean;
  /** Fade it back so the fake stands out after the round. */
  dim: boolean;
  celebrate: boolean;
  onSelect: (messageId: string) => void;
};

const TONE: Record<BubbleState, string> = {
  idle: 'border-bubble-line bg-bubble',
  selected: 'border-accent bg-accent-soft ring-2 ring-accent',
  cleared: 'border-bubble-line bg-bubble opacity-60',
  fake: 'animate-pop border-fake bg-fake-soft ring-2 ring-fake',
  found: 'animate-pop border-fake bg-fake-soft ring-2 ring-fake',
};

const Bubble = ({
  message,
  senderName,
  state,
  firstOfGroup,
  interactive,
  dim,
  celebrate,
  onSelect,
}: BubbleProps) => {
  const isFake = state === 'fake' || state === 'found';
  const shape = `relative inline-block max-w-[88%] rounded-2xl border px-3 pb-2 pt-1.5 text-left text-[15px] leading-snug text-ink break-words transition-opacity duration-700 ${
    firstOfGroup ? 'rounded-tl-md' : ''
  } ${TONE[state]} ${dim ? 'opacity-60' : ''}`;

  const body = (
    <>
      <span className="whitespace-pre-wrap">{message.text}</span>
      {/* Invisible copy of the time reserves room so the real one never covers text. */}
      <span aria-hidden="true" className="invisible ml-2 text-[11px]">
        {message.time}
      </span>
      <span className="absolute bottom-1 right-2.5 text-[11px] text-muted">
        {message.time}
      </span>
      {isFake && (
        <span className="absolute -right-2 -top-2.5 rotate-6 animate-stamp rounded-md bg-fake px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
          Fake
        </span>
      )}
      {celebrate && state === 'found' && (
        <span aria-hidden="true" className="pointer-events-none">
          {BURST.map((p, i) => (
            <span
              key={i}
              className={`absolute left-1/2 top-1/2 -ml-2.5 -mt-2.5 animate-burst text-lg ${p.dir}`}
            >
              {p.emoji}
            </span>
          ))}
        </span>
      )}
    </>
  );

  return (
    <>
      <div className={celebrate && state === 'fake' ? 'animate-shake' : ''}>
        {interactive ? (
          <button
            type="button"
            aria-pressed={state === 'selected'}
            aria-label={`${senderName} at ${message.time}: ${message.text}`}
            onClick={() => onSelect(message.id)}
            className={`${shape} cursor-pointer transition-[transform,border-color] duration-150 hover:border-accent active:scale-[0.98]`}
          >
            {body}
          </button>
        ) : (
          <div className={shape}>{body}</div>
        )}
      </div>
      {state === 'cleared' && (
        <p className="ml-1 mt-1 text-xs font-semibold text-ok">
          ✓ Not the fake
        </p>
      )}
      {state === 'found' && (
        <p className="ml-1 mt-1.5 animate-rise text-xs font-semibold text-fake [animation-delay:500ms]">
          🕵️ You found it
        </p>
      )}
      {state === 'fake' && (
        <p className="ml-1 mt-1.5 animate-rise text-xs font-semibold text-fake [animation-delay:500ms]">
          This was the fake
        </p>
      )}
    </>
  );
};
