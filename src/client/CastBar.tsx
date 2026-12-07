import { useState } from 'react';
import type { Character } from '../shared/types';
import { Avatar } from './Avatar';
import { UNKNOWN_COLOR } from './helpers';

type CastBarProps = {
  cast: readonly Character[];
  colors: ReadonlyMap<string, string>;
};

/** Character chips. Tap one to see who they are and how they text. */
export const CastBar = ({ cast, colors }: CastBarProps) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = cast.find((c) => c.id === openId) ?? null;

  return (
    <div className="pb-2.5">
      <p className="px-4 pb-1.5 text-xs text-muted">
        Tap a friend to see how they text
      </p>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4">
        {cast.map((c) => {
          const color = colors.get(c.id) ?? UNKNOWN_COLOR;
          const isOpen = c.id === openId;
          return (
            <button
              key={c.id}
              type="button"
              aria-expanded={isOpen}
              aria-controls="cast-card"
              onClick={() => setOpenId(isOpen ? null : c.id)}
              className={`flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border pl-1 pr-3 text-sm font-semibold transition-colors ${
                isOpen
                  ? 'border-transparent text-ink'
                  : 'border-line bg-surface text-ink hover:bg-chat'
              }`}
              style={
                isOpen
                  ? {
                      backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
                    }
                  : undefined
              }
            >
              <Avatar emoji={c.avatar} color={color} size="sm" />
              {c.name}
            </button>
          );
        })}
      </div>

      {open !== null && (
        <div
          id="cast-card"
          className="mx-4 mt-2.5 flex animate-rise gap-3 rounded-2xl border border-line bg-chat p-3"
        >
          <Avatar
            emoji={open.avatar}
            color={colors.get(open.id) ?? UNKNOWN_COLOR}
            size="lg"
          />
          <div className="min-w-0 flex-1 text-sm">
            <p
              className="font-bold"
              style={{ color: colors.get(open.id) ?? UNKNOWN_COLOR }}
            >
              {open.name}
            </p>
            <p className="text-ink">{open.bio}</p>
            <p className="mt-1 text-muted">
              <span className="font-semibold text-ink">Texts like: </span>
              {open.style}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpenId(null)}
            aria-label={`Close ${open.name}'s card`}
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-surface"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
