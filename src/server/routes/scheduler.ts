// Scheduled tasks. Central registers them in devvit.json under "scheduler.tasks".
import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { postDailyPuzzle, scheduledPostDate } from '../daily';

export const scheduler = new Hono();

/** Cron task `daily-post`: create today's puzzle post. Safe to run more than once a day. */
scheduler.post('/daily-post', async (c) => {
  const date = scheduledPostDate();
  try {
    const result = await postDailyPuzzle(date);
    if (result.status === 'posted') {
      console.log(`daily-post ${date}: posted ${result.postId}`);
    } else if (result.status === 'no_puzzle') {
      console.error(`daily-post ${date}: the bank has no puzzle for this date`);
    } else {
      console.log(`daily-post ${date}: skipped (${result.status})`);
    }
    return c.json<TaskResponse>({}, 200);
  } catch (error) {
    console.error(`daily-post ${date} failed:`, error);
    return c.json<TaskResponse>({}, 500);
  }
});
