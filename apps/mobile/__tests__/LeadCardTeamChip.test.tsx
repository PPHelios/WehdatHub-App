import React from 'react';
import { render, screen } from '@testing-library/react-native';
import type { ApiLead } from '@wehdathub/shared';
import { LeadCard } from '../src/components/LeadCard';
import { setSoloAccount } from '../src/soloAccount';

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

test('solo accounts hide the assignee row and team chip on lead cards', async () => {
  setSoloAccount(true);
  try {
    await render(<LeadCard lead={{ ...lead, assigneeTeamLeadName: 'Karim' }} lang="en" onPress={() => undefined} />);
    expect(screen.queryByTestId('lead-assignee-L-0002')).toBeNull();
    expect(screen.queryByTestId('lead-team-L-0002')).toBeNull();
  } finally {
    setSoloAccount(false);
  }
});

test('showing and follow-up dates use calendar and phone icons respectively', async () => {
  const nextFollowUpAt = '2026-12-30T10:00:00Z';
  const { rerender } = await render(<LeadCard lead={{ ...lead, nextFollowUpAt, followUpKind: 'viewing' }} lang="en" onPress={() => undefined} />);
  expect(screen.getByTestId('icon-calendar')).toBeTruthy();
  expect(screen.queryByTestId('icon-phone')).toBeNull();
  await rerender(<LeadCard lead={{ ...lead, nextFollowUpAt, followUpKind: 'call' }} lang="en" onPress={() => undefined} />);
  expect(screen.getByTestId('icon-phone')).toBeTruthy();
  expect(screen.queryByTestId('icon-calendar')).toBeNull();
});
