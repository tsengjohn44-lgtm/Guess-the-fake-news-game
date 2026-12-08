import { useCallback, useEffect, useState } from 'react';
import type { LeaderboardResponse, StatsResponse } from '../shared/types';
import { getLeaderboard, getStats } from './api';
import { toLoadable, type Loadable } from './helpers';

export type Boards = {
  leaderboard: Loadable<LeaderboardResponse>;
  stats: Loadable<StatsResponse>;
  retryLeaderboard: () => void;
  retryStats: () => void;
};

/**
 * Loads today's leaderboard and stats together, once the round is over.
 * Each has its own loading and error state, so one failing doesn't hide the other.
 */
export const useBoards = (): Boards => {
  const [leaderboard, setLeaderboard] = useState<Loadable<LeaderboardResponse>>(
    { status: 'loading' }
  );
  const [stats, setStats] = useState<Loadable<StatsResponse>>({
    status: 'loading',
  });

  useEffect(() => {
    let live = true;
    void getLeaderboard().then((res) => {
      if (live) setLeaderboard(toLoadable(res));
    });
    void getStats().then((res) => {
      if (live) setStats(toLoadable(res));
    });
    return () => {
      live = false;
    };
  }, []);

  const retryLeaderboard = useCallback(() => {
    setLeaderboard({ status: 'loading' });
    void getLeaderboard().then((res) => setLeaderboard(toLoadable(res)));
  }, []);

  const retryStats = useCallback(() => {
    setStats({ status: 'loading' });
    void getStats().then((res) => setStats(toLoadable(res)));
  }, []);

  return { leaderboard, stats, retryLeaderboard, retryStats };
};
