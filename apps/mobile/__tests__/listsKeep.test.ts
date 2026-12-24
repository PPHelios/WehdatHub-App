import { dehydrate, QueryClient } from '@tanstack/react-query';
import { persistQueryClientRestore } from '@tanstack/react-query-persist-client';
import { listsBuster, shouldKeep } from '../src/lists';

test('only the plain unit list is saved on the phone; contact, lease and lease-contact keys never are', () => {
  expect(shouldKeep(['units', 'a'])).toBe(true);
  expect(shouldKeep(['unit', 'U-1'])).toBe(true);
  expect(shouldKeep(['unit', 'U-1', 'contact'])).toBe(false);
  expect(shouldKeep(['unit', 'U-1', 'lease'])).toBe(false);
  expect(shouldKeep(['unit', 'U-1', 'lease-contacts'])).toBe(false);
  expect(shouldKeep(['leads'])).toBe(false);
  expect(shouldKeep(['platform', 'today'])).toBe(false);
}) ;

test.each(['broker-a', 'broker-b', undefined])('restores offline units only for their broker (%s)', async (brokerId) => {
  const queryKey = ['units'];
  const saved = new QueryClient();
  saved.setQueryData(queryKey, ['unit-for-broker-a']);
  const queryClient = new QueryClient();
  const persister = {
    restoreClient: () => ({ timestamp: Date.now(), buster: listsBuster('broker-a'), clientState: dehydrate(saved) }),
    removeClient: jest.fn(),
    persistClient: jest.fn(),
  };
  await persistQueryClientRestore({ queryClient, persister, buster: listsBuster(brokerId) });
  expect(queryClient.getQueryData(queryKey)).toEqual(brokerId === 'broker-a' ? ['unit-for-broker-a'] : undefined);
  expect(persister.removeClient).toHaveBeenCalledTimes(brokerId === 'broker-a' ? 0 : 1);
  saved.clear();
  queryClient.clear();
});
