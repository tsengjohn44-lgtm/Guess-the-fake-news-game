import { useEffect, useMemo, useRef } from 'react';
import type { Message, PlayState, PublicPuzzle } from '../shared/types';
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
  /** False while a guess is being checked or after the round. */
  interactive: boolean;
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
  onSelect,
}: ChatViewProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const cast = useMemo(
    () => new Map(puzzle.cast.map((c) => [c.id, c])),
    [puzzle.cast]
  );
  const fakeId = play.reveal?.fakeId ?? null;
  const over = isRoundOver(play.status);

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
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-chat px-3 pb-4 pt-3"
    >
      <p className="mx-auto mb-1 w-fit max-w-full rounded-full bg-surface px-3 py-1 text-center text-xs text-muted shadow-sm">
        {over
          ? 'Round over. The fake is highlighted.'
          : 'One message is fake. Tap it, then hit Accuse.'}
      </p>

      <ol aria-label={`${puzzle.title} group chat`}>
        {puzzle.messages.map((m, i) => {
          if (m.leftChat === true) {
            return (
              <li
                key={m.id}
                data-message-id={m.id}
                className="my-3 text-center text-xs text-muted"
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
              className={`flex items-start gap-2 ${firstOfGroup ? 'mt-3' : 'mt-1'}`}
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
                  onSelect={onSelect}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

type BubbleProps = {
  message: Message;
  senderName: string;
  state: BubbleState;
  firstOfGroup: boolean;
  interactive: boolean;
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
  onSelect,
}: BubbleProps) => {
  const shape = `relative inline-block max-w-[88%] rounded-2xl border px-3 pb-2 pt-1.5 text-left text-[15px] leading-snug text-ink break-words ${
    firstOfGroup ? 'rounded-tl-md' : ''
  } ${TONE[state]}`;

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
      {(state === 'fake' || state === 'found') && (
        <span className="absolute -right-2 -top-2.5 rotate-6 rounded-md bg-fake px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
          Fake
        </span>
      )}
    </>
  );

  return (
    <>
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
      {state === 'cleared' && (
        <p className="ml-1 mt-1 text-xs font-semibold text-ok">
          ✓ Not the fake
        </p>
      )}
      {state === 'found' && (
        <p className="ml-1 mt-1.5 text-xs font-semibold text-fake">
          🕵️ You found it
        </p>
      )}
      {state === 'fake' && (
        <p className="ml-1 mt-1.5 text-xs font-semibold text-fake">
          This was the fake
        </p>
      )}
    </>
  );
};
