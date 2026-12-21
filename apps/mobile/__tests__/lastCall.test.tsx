import React from 'react';
import { render, screen } from '@testing-library/react-native';
import type { ApiLead } from '@wehdathub/shared';
import { LeadCard } from '../src/components/LeadCard';
import { lastCallLine } from '../src/lastCall';

const now = Date.parse('2026-12-02T12:00:00Z');
const twoHoursAgo = '2026-12-02T10:00:00Z';

test('last call line reads in both languages and hides when there is no outcome', () => {
  expect(lastCallLine({ lastCallOutcome: 'no_answer', lastContactAt: twoHoursAgo }, 'en', now)).toBe('Last call: No answer · 2 hours ago');
  expect(lastCallLine({ lastCallOutcome: 'no_answer', lastContactAt: twoHoursAgo }, 'ar', now)).toBe('آخر مكالمة: ما ردش · منذ ساعتين');
  expect(lastCallLine({ lastCallOutcome: 'answered', lastContactAt: null }, 'en', now)).toBe('Last call: answered');
  expect(lastCallLine({ lastCallOutcome: null, lastContactAt: twoHoursAgo }, 'en', now)).toBeNull();
});

test('an unknown result gets a neutral label, and only an older server lends the contact time', () => {
  expect(lastCallLine({ lastCallOutcome: 'voicemail' as ApiLead['lastCallOutcome'], lastContactAt: null }, 'en', now)).toBe('Last call: logged');
  expect(lastCallLine({ lastCallOutcome: 'no_answer', lastContactAt: twoHoursAgo, lastAttemptAt: null }, 'en', now)).toBe('Last call: No answer');
  expect(lastCallLine({ lastCallOutcome: 'busy', lastContactAt: twoHoursAgo }, 'en', now)).toBe('Last call: Busy');
});

test('lead card tags only no-answer leads', async () => {
  const lead = { ref: 'L-0001', name: 'C', phones: [], kind: 'buyer', stage: 'new', version: 1 } as unknown as ApiLead;
  const { rerender } = await render(<LeadCard lead={{ ...lead, lastCallOutcome: 'no_answer' }} lang="en" onPress={() => undefined} />);
  expect(screen.getByTestId('lead-card-noanswer-L-0001')).toBeTruthy();
  await rerender(<LeadCard lead={{ ...lead, lastCallOutcome: 'answered' }} lang="en" onPress={() => undefined} />);
  expect(screen.queryByTestId('lead-card-noanswer-L-0001')).toBeNull();
});
