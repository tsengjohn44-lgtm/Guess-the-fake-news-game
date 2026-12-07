import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GAME_NAME, MAX_GUESSES } from '../shared/game';

// Feed (inline) view. Keep it light, and never call GET /api/puzzle here (api.md rule 5:
// the solve timer starts on that call).

const TEASER = [
  { avatar: '🦊', color: 'var(--cast-1)', text: 'who ate my leftovers??' },
  { avatar: '🐢', color: 'var(--cast-2)', text: 'wasnt me i was at the gym' },
  { avatar: '🐙', color: 'var(--cast-3)', text: 'you were on the couch 😂' },
];

export const Splash = () => (
  <div className="flex h-full flex-col items-center justify-center gap-4 bg-app px-6 text-center">
    <ol
      aria-hidden="true"
      className="w-full max-w-[270px] space-y-1.5 text-left [@media(max-height:400px)]:hidden"
    >
      {TEASER.map((line, i) => (
        <li key={i} className="flex items-center gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base"
            style={{
              backgroundColor: `color-mix(in srgb, ${line.color} 16%, transparent)`,
            }}
          >
            {line.avatar}
          </span>
          <span
            className={`relative rounded-2xl rounded-tl-md border px-3 py-1.5 text-sm ${
              i === 1
                ? 'border-accent bg-accent-soft ring-2 ring-accent'
                : 'border-bubble-line bg-chat'
            }`}
          >
            {line.text}
            {i === 1 && (
              <span className="absolute -right-3 -top-2.5 rotate-6 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-accent-ink">
                Fake?
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>

    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
        Daily puzzle
      </p>
      <h1 className="mt-0.5 text-2xl font-extrabold">🕵️ {GAME_NAME}</h1>
      <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
        One message in this group chat is fake. Find it in {MAX_GUESSES}{' '}
        guesses.
      </p>
    </div>

    <button
      type="button"
      className="h-11 cursor-pointer rounded-full bg-accent px-7 text-[15px] font-bold text-accent-ink active:opacity-80"
      onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
    >
      Play today&rsquo;s chat
    </button>
  </div>
);

const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
