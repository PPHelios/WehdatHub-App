import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PortalAlertsBox } from '../src/components/PortalAlertsBox';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { portalAlerts: jest.fn(), savePortalAlerts: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PortalAlertsBox /></QueryClientProvider>);

test('the portal alerts switch shows the saved choice and saves a change', async () => {
  m.portalAlerts.mockResolvedValue({ on: true });
  m.savePortalAlerts.mockResolvedValue({ on: false });
  await wrap();
  const sw = await screen.findByTestId('portal-alerts-switch');
  await waitFor(() => expect(screen.getByTestId('portal-alerts-switch').props.value).toBe(true));
  await fireEvent(sw, 'valueChange', false);
  await waitFor(() => expect(m.savePortalAlerts).toHaveBeenCalledWith(false));
});
