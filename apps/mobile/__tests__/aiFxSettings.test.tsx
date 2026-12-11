import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError } from '@wehdathub/shared';
import type { AiUsage } from '@wehdathub/shared';
import { AiUsageCard, FxRatesScreen } from '../src/screens/MoreScreens';
import { api } from '../src/api';
import { errorText } from '../src/errors';

jest.mock('../src/api', () => ({ api: { fx: jest.fn(), saveFx: jest.fn(), saveAiLimits: jest.fn(), setManagersCanEditAi: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const ai = (over: Partial<AiUsage> = {}): AiUsage => ({ mode: 'per_user', defaultCredits: 30, managerCanEdit: false, canEdit: true, mine: { allowance: 30, used: 1, remaining: 29 }, people: [{ id: 'p1', name: 'Sara', role: 'broker', override: null, allowance: 30, used: 5 }], ...over });
const fx = async () => await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><FxRatesScreen /></QueryClientProvider>);
beforeEach(() => jest.clearAllMocks());

describe('AI limits editor', () => {
  test('canEdit shows the editor and saves the typed limits', async () => {
    m.saveAiLimits.mockResolvedValue({ ai: ai() });
    const onSaved = jest.fn();
    await render(<AiUsageCard ai={ai()} ar={false} onSaved={onSaved} />);
    expect(screen.queryByTestId('sw-managers-ai')).toBeNull(); // owner only
    await fireEvent.changeText(screen.getByTestId('ai-over-p1'), '12');
    await fireEvent.press(screen.getByTestId('ai-save'));
    await waitFor(() => expect(m.saveAiLimits).toHaveBeenCalledWith({ mode: 'per_user', defaultCredits: '30', overrides: { p1: '12' } }));
    expect(onSaved).toHaveBeenCalled();
  });

  test('a bad number is stopped before the server', async () => {
    await render(<AiUsageCard ai={ai()} ar={false} />);
    await fireEvent.changeText(screen.getByTestId('ai-default'), '3.5');
    await fireEvent.press(screen.getByTestId('ai-save'));
    expect(await screen.findByTestId('ai-bad')).toBeTruthy();
    expect(m.saveAiLimits).not.toHaveBeenCalled();
  });

  test('the agency owner can let managers change it', async () => {
    m.setManagersCanEditAi.mockResolvedValue({ ai: ai() });
    await render(<AiUsageCard ai={ai()} ar={false} owner />);
    await fireEvent(screen.getByTestId('sw-managers-ai'), 'valueChange', true);
    await waitFor(() => expect(m.setManagersCanEditAi).toHaveBeenCalledWith(true));
  });

  test('read only without canEdit', async () => {
    await render(<AiUsageCard ai={ai({ canEdit: false })} ar={false} owner />);
    expect(screen.queryByTestId('ai-editor')).toBeNull();
    expect(screen.getByText(/has not allowed managers/)).toBeTruthy();
  });
});

describe('FX rates', () => {
  test('shows missing rates and saves', async () => {
    m.fx.mockResolvedValue({ rates: { USD: '50', EUR: null }, missing: ['EUR'] });
    m.saveFx.mockResolvedValue({ rates: {} });
    await fx();
    expect(await screen.findByTestId('fx-missing')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('fx-eur'), '55.5');
    await fireEvent.press(screen.getByTestId('fx-save'));
    await waitFor(() => expect(m.saveFx).toHaveBeenCalledWith({ USD: '50', EUR: '55.5', referenceCurrency: '', referenceRate: '' }));
  });

  test('a bad rate is stopped before the server', async () => {
    m.fx.mockResolvedValue({ rates: { USD: '50', EUR: '55' }, missing: [] });
    await fx();
    await fireEvent.changeText(await screen.findByTestId('fx-usd'), 'abc');
    await fireEvent.press(screen.getByTestId('fx-save'));
    expect(await screen.findByTestId('fx-bad')).toBeTruthy();
    expect(m.saveFx).not.toHaveBeenCalled();
  });

  test('an older server (404) says to update the server', () => {
    expect(errorText(new ApiClientError(404, 'not_found'), 'en', 'server')).toMatch(/needs an update/);
  });

});
