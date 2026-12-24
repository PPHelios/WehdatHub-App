import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import NetInfo from '@react-native-community/netinfo';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { OfflineFrame, usePhoneInsets } from '../src/offline';

function Edges() {
  const page = React.useContext(SafeAreaInsetsContext)?.top;
  return <Text>{`page ${page}, phone ${usePhoneInsets().top}`}</Text>;
}

test('the offline banner takes the top edge, so a page below it starts at its own header', async () => {
  let tell: (s: unknown) => void = () => undefined;
  jest.spyOn(NetInfo, 'addEventListener').mockImplementation(((fn: typeof tell) => { tell = fn; return () => undefined; }) as never);
  jest.mocked(useSafeAreaInsets).mockReturnValue({ top: 50, bottom: 20, left: 0, right: 0 });
  await render(<OfflineFrame><Edges /></OfflineFrame>);
  expect(screen.getByText('page 50, phone 50')).toBeTruthy();
  await act(async () => { tell({ isConnected: false }); });
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.getByText('page 0, phone 50')).toBeTruthy();
  await act(async () => { tell({ isConnected: true, isInternetReachable: true }); });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('page 50, phone 50')).toBeTruthy();
});
