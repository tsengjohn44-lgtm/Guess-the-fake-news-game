// Thin wrappers over Devvit client effects (confirmed in node_modules/@devvit/client/effects/*.d.ts)
// and the clipboard. They never throw, so a missing host just means no toast.
import { showLoginPrompt, showToast } from '@devvit/web/client';

export const toast = (text: string): void => {
  try {
    showToast(text);
  } catch {
    // Not running inside Reddit (local mock build).
  }
};

export const promptLogin = (): void => {
  try {
    showLoginPrompt();
  } catch {
    // Not running inside Reddit (local mock build).
  }
};

/** Copies text. Uses the async clipboard API, then an execCommand fallback for webviews. */
export const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Blocked in some iframes. Try the old way.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
};
