import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ColdCallCard } from '../src/components/ColdCallCard';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));

test('adds up campaigns into progress, what is left and results, and leads back to calling', async () => {
  const c = { runId: 'r1', sheetId: 's1', campaign: 'Spring', sheet: 'Mivida', attempted: 5, eligible: 10, newLeads: 1, ownersAdded: 2, unitsCreated: 0, overdue: 1, stalled: true };
  await render(<ColdCallCard lang="en" campaigns={[c, { ...c, runId: 'r2', sheetId: 's2', attempted: 3 }]} />);
  expect(screen.getByText('Called 8 of 20')).toBeTruthy();
  expect(screen.getByText('12 left')).toBeTruthy();
  expect(screen.getByText('Results: 2 leads · 4 owners · 0 units')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('home-cold-continue'));
  expect(mockNavigate).toHaveBeenCalledWith('ColdCalls');
});

test('a caller sees their own progress and goes to the due queue; nothing at all shows no card', async () => {
  const view = await render(<ColdCallCard lang="en" due={{ due: 3, sheetId: 's1', done: 4, remaining: 6 }} />);
  expect(screen.getByText('Called 4 of 10')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('home-cold-continue'));
  expect(mockNavigate).toHaveBeenCalledWith('ColdCallSheet', expect.objectContaining({ id: 'all-due' }));
  await view.unmount();
  await render(<ColdCallCard lang="en" />);
  expect(screen.queryByTestId('home-cold-card')).toBeNull();
});
