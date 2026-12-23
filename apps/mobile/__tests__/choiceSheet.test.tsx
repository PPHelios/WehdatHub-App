import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ChoiceSheet, type ChoiceAsk } from '../src/components/Sheet';

function Host({ first }: { first: (set: (a: ChoiceAsk) => void) => ChoiceAsk }) {
  const [ask, setAsk] = React.useState<ChoiceAsk | null>(() => first((a) => setAsk(a)));
  return <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel="Cancel" />;
}

test('an action that opens another ask keeps the sheet open', async () => {
  const result = await render(<Host first={(set) => ({ title: 'One', actions: [{ label: 'Next', testID: 'next', onPress: () => set({ title: 'Two', actions: [{ label: 'Done', testID: 'done', onPress: () => undefined }] }) }] })} />);
  await act(async () => { fireEvent.press(screen.getByTestId('next')); });
  expect(screen.getByText('Two')).toBeTruthy();
  await result.unmount();
});

test('an async action closes the sheet once it finishes', async () => {
  const onClose = jest.fn();
  let finish: () => void = () => undefined;
  const run = () => new Promise<void>((resolve) => { finish = resolve; });
  const result = await render(<ChoiceSheet ask={{ title: 'One', actions: [{ label: 'Go', testID: 'go', onPress: run }] }} onClose={onClose} cancelLabel="Cancel" />);
  await act(async () => { fireEvent.press(screen.getByTestId('go')); });
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => { finish(); });
  expect(onClose).toHaveBeenCalled();
  await result.unmount();
});
