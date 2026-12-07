import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { utcDate } from '../../shared/game';
import { createPost } from '../core/post';
import { postDailyPuzzle } from '../daily';
import type { DailyPostResult } from '../daily';

export const menu = new Hono();

const postTodayResponse = (result: DailyPostResult): UiResponse => {
  switch (result.status) {
    case 'posted':
      return {
        showToast: {
          text: `Posted the puzzle for ${result.date}.`,
          appearance: 'success',
        },
        navigateTo: result.url,
      };
    case 'already_posted':
      return result.url === null
        ? { showToast: `The puzzle for ${result.date} is already posted.` }
        : {
            showToast: `The puzzle for ${result.date} is already posted.`,
            navigateTo: result.url,
          };
    case 'busy':
      return {
        showToast: `The post for ${result.date} is being created. Try again in a few minutes.`,
      };
    case 'no_puzzle':
      return {
        showToast: `There's no puzzle in the bank for ${result.date}.`,
      };
  }
};

/** Mod menu "Post today's puzzle": the manual fallback for the daily-post task. */
menu.post('/post-today', async (c) => {
  const date = utcDate();
  try {
    return c.json<UiResponse>(
      postTodayResponse(await postDailyPuzzle(date)),
      200
    );
  } catch (error) {
    console.error(`post-today ${date} failed:`, error);
    return c.json<UiResponse>(
      { showToast: `Couldn't create the post for ${date}. Try again.` },
      400
    );
  }
});

menu.post('/post-create', async (c) => {
  try {
    const post = await createPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create post',
      },
      400
    );
  }
});

menu.post('/example-form', async (c) => {
  return c.json<UiResponse>(
    {
      showForm: {
        name: 'exampleForm',
        form: {
          title: 'Example form',
          fields: [{ name: 'message', label: 'Message', type: 'string' }],
        },
      },
    },
    200
  );
});
