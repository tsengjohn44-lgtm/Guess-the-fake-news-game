import { Hono } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { utcDate } from '../../shared/game';
import { postDailyPuzzle } from '../daily';

export const triggers = new Hono();

/**
 * On install, post today's puzzle right away (dated, through the same guard as
 * the daily-post task), so the subreddit doesn't wait until 00:00 UTC.
 */
triggers.post('/on-app-install', async (c) => {
  const date = utcDate();
  try {
    const result = await postDailyPuzzle(date);
    console.log(
      `on-app-install in r/${context.subredditName}: daily post ${date} ${result.status}`
    );
    return c.json<TriggerResponse>({}, 200);
  } catch (error) {
    console.error(`on-app-install: daily post ${date} failed:`, error);
    return c.json<TriggerResponse>({}, 400);
  }
});
