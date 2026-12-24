import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { pickNext, setNextShowing } from '../nextShowing';
import { useInSample } from '../sample';

const EVERY = 10 * 60_000;

/**
 * Keeps the live info outside the app (Dynamic Island, Android countdown) on the person's next showing. Draws nothing.
 * Its query sits under ['viewings'], so booking, moving or closing a showing refreshes it like every showing list.
 */
export function NextShowing() {
  const status = useAuth((s) => s.status);
  const broker = useAuth((s) => s.broker);
  const inSample = useInSample(); // the phone's own screen keeps the real showing
  const signedIn = status === 'signedIn' && Boolean(broker);
  const teamLead = broker?.role === 'team_lead';
  const q = useQuery({
    queryKey: ['viewings', 'next', broker?.id],
    enabled: signedIn && !inSample,
    refetchOnWindowFocus: 'always',
    refetchInterval: EVERY,
    queryFn: async () => {
      const now = Date.now();
      // A team lead's list also holds the team's showings: their own booked times say which ones are theirs.
      const [list, mine] = await Promise.all([api.viewings({ limit: 50 }), teamLead ? api.slots(new Date(now - 3600_000).toISOString(), new Date(now + 7 * 86_400_000).toISOString()) : null]);
      return { items: list.items, mine: mine?.items };
    },
  });
  const { data, dataUpdatedAt } = q;
  useEffect(() => {
    if (status === 'signedOut') void setNextShowing(null);
    else if (signedIn && !inSample && data) void setNextShowing(pickNext(data.items, currentLang(), Date.now(), data.mine));
  }, [status, signedIn, inSample, data, dataUpdatedAt]);
  return null;
}
