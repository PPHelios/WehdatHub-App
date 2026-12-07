import React from 'react';
import { render, screen } from '@testing-library/react-native';
import type { ApiLead } from '@wehdathub/shared';
import { LeadCard } from '../src/components/LeadCard';

const lead = { ref: 'L-0001', name: 'Client', phones: [], kind: 'buyer', stage: 'new', assignee: 'Mona', assigneeId: 'b1', version: 1 } as unknown as ApiLead;

test('assignee photo shows beside the name only when the lead carries one', async () => {
  const { rerender } = await render(<LeadCard lead={{ ...lead, assigneeAvatarUrl: 'https://x/a.jpg' }} lang="en" onPress={() => undefined} />);
  expect(screen.getByTestId('avatar-photo')).toBeTruthy();
  expect(screen.getByText('Mona')).toBeTruthy();
  await rerender(<LeadCard lead={lead} lang="en" onPress={() => undefined} />);
  expect(screen.queryByTestId('avatar-photo')).toBeNull();
});

test('the avatar is the assigned broker; an owner assignee shows none; a team lead assignee shows theirs', async () => {
  const { rerender } = await render(<LeadCard lead={{ ...lead, assigneeRole: 'manager' } as ApiLead} lang="en" onPress={() => undefined} />);
  expect(screen.getAllByTestId('avatar')).toHaveLength(1);
  await rerender(<LeadCard lead={{ ...lead, assigneeRole: 'owner', assigneeAvatarUrl: null } as ApiLead} lang="en" onPress={() => undefined} />);
  expect(screen.queryByTestId('avatar')).toBeNull();
  expect(screen.getByText('Mona')).toBeTruthy();
  await rerender(<LeadCard lead={{ ...lead, assigneeRole: 'team_lead', assigneeAvatarUrl: null } as ApiLead} lang="en" onPress={() => undefined} />);
  expect(screen.getAllByTestId('avatar')).toHaveLength(1);
});
