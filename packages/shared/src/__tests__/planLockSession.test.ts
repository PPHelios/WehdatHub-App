import { expect, it, vi } from 'vitest';
import { createApiClient, PlanLockedError } from '../api';

it.each([false, true])('only shows a plan notice for the current session (switched: %s)', async (switched) => {
  let token = 'first-session';
  const onPlanLocked = vi.fn();
  const api = createApiClient({
    baseUrl: 'https://example.test',
    getToken: () => token,
    onPlanLocked,
    fetchImpl: async () => {
      if (switched) token = 'next-session';
      return Response.json({ error: 'plan_readonly' }, { status: 402 });
    },
  });

  await expect(api.me()).rejects.toBeInstanceOf(PlanLockedError);
  expect(onPlanLocked).toHaveBeenCalledTimes(switched ? 0 : 1);
});
