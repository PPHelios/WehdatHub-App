import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError } from '@wehdathub/shared';
import { api } from '../src/api';
import { LeadOffers } from '../src/components/LeadOffers';

jest.mock('../src/api', () => ({ api: { leadOffers: jest.fn(), addLeadOffer: jest.fn(), answerLeadOffer: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const offer = { id: 'o1', unit: 'A-1', by: 'client', amount: 5e6, amountText: '5M EGP', depositText: null, validUntil: null, status: 'open', at: '2026-12-23T10:00:00Z', addedBy: null };
const onStage = jest.fn();
const show = (canWork = true) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeadOffers leadRef="L-0001" canWork={canWork} lang="en" onStage={onStage} /></QueryClientProvider>);
beforeEach(() => { jest.clearAllMocks(); m.leadOffers.mockResolvedValue({ items: [offer], suggestStage: 'negotiation' }); });

test('an offer is answered, and the stage is only suggested', async () => {
  m.answerLeadOffer.mockResolvedValue({});
  await show();
  await fireEvent.press(await screen.findByTestId('offer-accepted-o1'));
  await waitFor(() => expect(m.answerLeadOffer).toHaveBeenCalledWith('L-0001', 'o1', 'accepted'));
  expect(onStage).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('offer-stage'));
  expect(onStage).toHaveBeenCalledWith('negotiation');
});

test('only the amount is needed; a refusal shows the reason and a retry keeps the same save id', async () => {
  m.addLeadOffer.mockRejectedValueOnce(new ApiClientError(422, 'offer_amount', undefined, { message: 'Enter the offer amount.' })).mockResolvedValue({});
  await show();
  await fireEvent.press(await screen.findByTestId('offer-add'));
  await fireEvent.changeText(screen.getByTestId('offer-amount'), '6 million');
  await fireEvent.press(screen.getByTestId('offer-save'));
  expect(await screen.findByTestId('offer-error')).toHaveTextContent('Enter the offer amount.');
  await fireEvent.press(screen.getByTestId('offer-save'));
  await waitFor(() => expect(m.addLeadOffer).toHaveBeenCalledTimes(2));
  expect(m.addLeadOffer.mock.calls[0][1]).toMatchObject({ amount: '6 million', by: 'client', unit: 'A-1' });
  expect(m.addLeadOffer.mock.calls[1][1].requestId).toBe(m.addLeadOffer.mock.calls[0][1].requestId);
});

test('someone who can only look sees no buttons', async () => {
  await show(false);
  expect(await screen.findByTestId('offer-open')).toBeTruthy();
  expect(screen.queryByTestId('offer-add')).toBeNull();
  expect(screen.queryByTestId('offer-accepted-o1')).toBeNull();
});
