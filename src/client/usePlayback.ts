import { useCallback, useEffect, useState } from 'react';
import type { Message } from '../shared/types';
import { typingDelay } from './helpers';

export type Playback = {
  /** How many messages are on screen. */
  shown: number;
  /** Character id shown as "typing…" right now, or null. */
  typingFrom: string | null;
  /** True once every message is on screen. */
  done: boolean;
  skip: () => void;
};

const GAP_MS = 90;
const SYSTEM_LINE_MS = 320;

/**
 * Plays the chat in one message at a time, with a typing indicator before each.
 * When `enabled` is false (round already started, or reduced motion) everything
 * shows at once. `enabled` is read once, on mount.
 */
export const usePlayback = (
  messages: readonly Message[],
  enabled: boolean
): Playback => {
  const total = messages.length;
  const [shown, setShown] = useState(enabled ? 0 : total);
  const [typingFrom, setTypingFrom] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(!enabled);

  useEffect(() => {
    if (skipped || shown >= total) return;
    const next = messages[shown];
    if (next === undefined) return;
    if (next.leftChat === true) {
      const t = setTimeout(() => setShown((n) => n + 1), SYSTEM_LINE_MS);
      return () => clearTimeout(t);
    }
    const startTyping = setTimeout(() => setTypingFrom(next.from), GAP_MS);
    const land = setTimeout(
      () => {
        setTypingFrom(null);
        setShown((n) => n + 1);
      },
      GAP_MS + typingDelay(next.text)
    );
    return () => {
      clearTimeout(startTyping);
      clearTimeout(land);
    };
  }, [messages, shown, skipped, total]);

  const skip = useCallback(() => setSkipped(true), []);

  const done = skipped || shown >= total;
  return {
    shown: done ? total : shown,
    typingFrom: done ? null : typingFrom,
    done,
    skip,
  };
};
