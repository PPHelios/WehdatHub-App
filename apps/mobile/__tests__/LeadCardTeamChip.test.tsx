import React from 'react';
import { render, screen } from '@testing-library/react-native';
import type { ApiLead } from '@wehdathub/shared';
import { LeadCard } from '../src/components/LeadCard';

const lead = { ref: 'L-0002', name: 'Client', phones: [], kind: 'buyer', stage: 'new', assignee: 'Mona', assigneeId: 'b1', version: 1 } as unknown as ApiLead;

test('the team chip shows the team lead name next to the assignee, in both languages', async () => {
  const { rerender } = await render(<LeadCard lead={{ ...lead, assigneeTeamLeadName: 'Karim' }} lang="en" onPress={() => undefined} />);
  expect(screen.getByText('Team Karim')).toBeTruthy();
  await rerender(<LeadCard lead={{ ...lead, assigneeTeamLeadName: 'كريم' }} lang="ar" onPress={() => undefined} />);
  expect(screen.getByText('فريق كريم')).toBeTruthy();
});

test('no team chip when the lead has no team (or an older server omits the field)', async () => {
  const { rerender } = await render(<LeadCard lead={{ ...lead, assigneeTeamLeadName: null }} lang="en" onPress={() => undefined} />);
  expect(screen.queryByTestId('lead-team-L-0002')).toBeNull();
  await rerender(<LeadCard lead={lead} lang="en" onPress={() => undefined} />);
  expect(screen.queryByTestId('lead-team-L-0002')).toBeNull();
});
