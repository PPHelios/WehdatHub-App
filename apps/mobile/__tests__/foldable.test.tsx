import React from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SideSafe, Split, useColumns, usePicked, useWide } from '../src/layout';

let mockSize = { width: 841, height: 701 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ ...mockSize, scale: 2, fontScale: 1 }) }));
const mockFocused = jest.fn(() => true);
jest.mock('@react-navigation/native', () => { const nav = { isFocused: () => mockFocused() }; return { useNavigation: () => nav }; });

const open = jest.fn();
function List() {
  const { pair, picked, pick } = usePicked(open);
  const list = <Pressable testID="row" onPress={() => pick('L-1')}><Text>row</Text></Pressable>;
  return pair ? <Split list={list} detail={<Text testID="detail">{picked ?? 'none'}</Text>} /> : list;
}
beforeEach(() => { open.mockClear(); mockSize = { width: 841, height: 701 }; });

test('an unfolded phone shows the list and the item side by side', async () => {
  await render(<List />);
  await fireEvent.press(screen.getByTestId('row'));
  expect(screen.getByTestId('detail')).toHaveTextContent('L-1');
  expect(open).not.toHaveBeenCalled();
});

test('folding it with an item open goes on to that item\'s page', async () => {
  const view = await render(<List />);
  await fireEvent.press(screen.getByTestId('row'));
  mockSize = { width: 380, height: 701 };
  await view.rerender(<List />);
  expect(screen.queryByTestId('detail')).toBeNull();
  expect(open).toHaveBeenCalledWith('L-1');
});

test('a closed phone, and a phone held sideways, open the item as a page', async () => {
  for (const size of [{ width: 380, height: 840 }, { width: 840, height: 380 }]) {
    mockSize = size;
    open.mockClear();
    const view = await render(<List />);
    expect(screen.queryByTestId('detail')).toBeNull();
    await fireEvent.press(screen.getByTestId('row'));
    expect(open).toHaveBeenCalledWith('L-1');
    await view.unmount();
  }
});

function Inside() {
  const { left, right } = useSafeAreaInsets();
  return <View><Text testID="edges">{`${left}/${right}`}</Text><Text testID="cols">{`${useColumns()}/${useWide()}`}</Text></View>;
}
test.each([[false, { paddingStart: 0, paddingEnd: 62 }], [true, { paddingStart: 62, paddingEnd: 0 }]])('the app keeps off a camera strip at the side (right to left: %s)', async (rtl, pad) => {
  const was = I18nManager.isRTL;
  (I18nManager as { isRTL: boolean }).isRTL = rtl;
  mockSize = { width: 910, height: 626 };
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 910, height: 626 }, insets: { top: 0, bottom: 20, left: 0, right: 62 } }}>
      <SideSafe><Inside /></SideSafe>
    </SafeAreaProvider>,
  );
  expect(StyleSheet.flatten(screen.getByTestId('side-safe').props.style)).toMatchObject(pad);
  expect(screen.getByTestId('edges')).toHaveTextContent('0/0');
  expect(screen.getByTestId('cols')).toHaveTextContent('2/false');
  (I18nManager as { isRTL: boolean }).isRTL = was;
});
