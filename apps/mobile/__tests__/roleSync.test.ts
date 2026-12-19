import { useAuth } from '../src/auth';

test('a role changed on the server replaces the saved one, for the same person only', async () => {
  useAuth.setState({ status: 'signedIn', token: 't', broker: { id: 'a', name: 'A', role: 'broker', lang: 'ar' } });
  expect(await useAuth.getState().syncRole({ id: 'b', name: 'B', role: 'owner', lang: 'ar' })).toBe(false);
  expect(await useAuth.getState().syncRole({ id: 'a', name: 'A', role: 'team_lead', lang: 'en' })).toBe(true);
  expect(useAuth.getState().broker).toMatchObject({ role: 'team_lead', lang: 'ar' });
});
