import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CampaignDetailScreen, CampaignsScreen, campaignFormError, insightText, periodRange } from '../src/screens/CampaignsScreens';
import { api } from '../src/api';

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
let mockRouteParams: Record<string, unknown> = {};
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack, addListener: () => () => undefined }),
  useRoute: () => ({ params: mockRouteParams }),
}));
jest.mock('../src/api', () => ({ api: { campaignReport: jest.fn(), campaigns: jest.fn(), campaignDetail: jest.fn(), createCampaign: jest.fn(), updateCampaign: jest.fn(), deleteCampaign: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = async (ui: React.ReactElement) => await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const nums = (o: object = {}) => ({ spend: 0, leads: 0, deals: 0, commission: 0, perLead: null, perDeal: null, ...o });
const report = {
  range: { from: '2026-11-01', to: '2026-11-30' },
  campaigns: [
    { id: 'c1', name: 'Zayed launch', platform: 'Facebook', startDate: '2026-11-01', endDate: '2026-12-31', cost: 10000, verdict: 'scale', ...nums({ spend: 10000, leads: 20, deals: 2, commission: 50000, perLead: 500, perDeal: 5000 }) },
    { id: 'c2', name: 'Google test', platform: 'Google', startDate: '2026-11-01', endDate: '2026-11-20', cost: 5000, verdict: 'stop', ...nums({ spend: 5000 }) },
  ],
  byPlatform: [
    { platform: 'Facebook', spendShare: 67, leadShare: 100, ...nums({ spend: 10000, leads: 20, deals: 2, perLead: 500 }) },
    { platform: 'Google', spendShare: 33, leadShare: 0, ...nums({ spend: 5000 }) },
  ],
  totals: nums({ spend: 15000, leads: 20, deals: 2, perLead: 750, perDeal: 7500, showings: 5, perShowing: 3000 }),
  previous: { range: { from: '2026-10-02', to: '2026-10-31' }, totals: nums({ spend: 10000, leads: 10, deals: 1, perLead: 1000, perDeal: 10000 }) },
  series: [{ key: '11-01', spend: 500, leads: 1, deals: 0 }, { key: '11-02', spend: 500, leads: 3, deals: 1 }],
  insights: [{ kind: 'no_leads', name: 'Google test', spend: 5000 }],
  noCampaign: { leads: 5, deals: 0, commission: 0 }, noCampaignShare: 20,
  platforms: ['Facebook', 'Google', 'Other'], filters: { platforms: [], campaignIds: [] },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = {};
  m.campaignReport.mockResolvedValue(report);
  m.campaigns.mockResolvedValue({ items: [{ id: 'c1', name: 'Zayed launch' }], platforms: ['Facebook', 'Google', 'Other'] });
});

test('keeps a platform summary when a single platform is selected', async () => {
  m.campaignReport.mockResolvedValue({ ...report, campaigns: report.campaigns.slice(0, 1), byPlatform: report.byPlatform.slice(0, 1) });
  await wrap(<CampaignsScreen />);
  expect(await screen.findByTestId('platform-summary')).toBeTruthy();
});

test('shows KPIs with change, insights, campaign rows with verdicts; a row and the new button navigate', async () => {
  await wrap(<CampaignsScreen />);
  expect(await screen.findByTestId('campaign-c1')).toBeTruthy();
  expect(screen.getByTestId('kpi-leads')).toBeTruthy();
  expect(screen.getByTestId('kpi-cps')).toHaveTextContent(/3,000/);
  expect(screen.getByTestId('insight-no_leads')).toBeTruthy();
  expect(screen.getByTestId('verdict-scale')).toBeTruthy();
  expect(screen.getByTestId('verdict-stop')).toBeTruthy();
  expect(screen.getByTestId('campaign-nocampaign')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('campaign-c1'));
  expect(mockNavigate).toHaveBeenCalledWith('CampaignDetail', { id: 'c1' });
  await fireEvent.press(screen.getByTestId('campaign-new'));
  expect(mockNavigate).toHaveBeenCalledWith('CampaignDetail', {});
});

test('a platform chip and the period chip refetch the report with those filters', async () => {
  await wrap(<CampaignsScreen />);
  await screen.findByTestId('campaign-c1');
  await fireEvent.press(screen.getByTestId('platform-Google'));
  await waitFor(() => expect(m.campaignReport).toHaveBeenLastCalledWith(expect.objectContaining({ platforms: ['Google'], campaignIds: [] })));
  await fireEvent.press(screen.getByTestId('campaign-picks-toggle'));
  await fireEvent.press(await screen.findByTestId('pick-c1'));
  await waitFor(() => expect(m.campaignReport).toHaveBeenLastCalledWith(expect.objectContaining({ platforms: ['Google'], campaignIds: ['c1'] })));
});

test('Pick dates shows from and until fields for the report range', async () => {
  await wrap(<CampaignsScreen />);
  await screen.findByTestId('campaign-c1');
  expect(screen.queryByTestId('campaign-range-from')).toBeNull();
  await fireEvent.press(screen.getByText('فترة تختارها'));
  expect(await screen.findByTestId('campaign-range-from')).toBeTruthy();
  expect(screen.getByTestId('campaign-range-to')).toBeTruthy();
});

test('an empty period shows the empty line', async () => {
  m.campaignReport.mockResolvedValue({ ...report, campaigns: [], byPlatform: [], totals: nums(), series: [], insights: [], noCampaign: { leads: 0, deals: 0, commission: 0 }, noCampaignShare: 0 });
  await wrap(<CampaignsScreen />);
  expect(await screen.findByTestId('campaign-empty')).toBeTruthy();
});

test('new campaign: a bad cost is refused before sending; a good one is sent as digits and the screen closes', async () => {
  m.createCampaign.mockResolvedValue({ ok: true, campaign: {} });
  await wrap(<CampaignDetailScreen />);
  await fireEvent.changeText(await screen.findByTestId('campaign-name'), 'Spring push');
  await fireEvent.press(screen.getByText('فيسبوك'));
  // The end date is picked from the calendar, which opens on today and allows nothing before the start.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  await fireEvent.press(screen.getByTestId('campaign-end'));
  await fireEvent.press(screen.getByTestId(`campaign-end-${today}`));
  await fireEvent.changeText(screen.getByTestId('campaign-cost'), '12abc');
  await fireEvent.press(screen.getByTestId('campaign-save'));
  expect(await screen.findByTestId('campaign-msg')).toBeTruthy();
  expect(m.createCampaign).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('campaign-cost'), '12,000');
  await fireEvent.press(screen.getByTestId('campaign-save'));
  await waitFor(() => expect(m.createCampaign).toHaveBeenCalledWith(expect.objectContaining({ name: 'Spring push', platform: 'Facebook', cost: '12000', endDate: today })));
  await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
});

test('an existing campaign shows its numbers and latest leads, saves as an update, and deletes after asking', async () => {
  mockRouteParams = { id: 'c1' };
  m.campaignDetail.mockResolvedValue({ campaign: { ...report.campaigns[0], note: null }, leads: [{ ref: 12, stage: 'new', day: '2026-11-05' }] });
  m.updateCampaign.mockResolvedValue({ ok: true, campaign: {} });
  m.deleteCampaign.mockResolvedValue({ ok: true });
  await wrap(<CampaignDetailScreen />);
  expect(await screen.findByTestId('campaign-lead-L-0012')).toBeTruthy();
  expect(screen.getByTestId('verdict-scale')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('campaign-save'));
  await waitFor(() => expect(m.updateCampaign).toHaveBeenCalledWith('c1', expect.objectContaining({ name: 'Zayed launch', cost: '10000' })));
  await fireEvent.press(screen.getByTestId('campaign-delete'));
  await fireEvent.press(await screen.findByTestId('campaign-delete-confirm'));
  await waitFor(() => expect(m.deleteCampaign).toHaveBeenCalledWith('c1'));
});

test('form rules, period ranges and insight sentences', () => {
  const ok = { name: 'A', platform: 'Facebook', startDate: '2026-11-01', endDate: '2026-12-01', cost: '100' };
  expect(campaignFormError(ok)).toBeNull();
  expect(campaignFormError({ ...ok, name: ' ' })).toBe('name');
  expect(campaignFormError({ ...ok, platform: '' })).toBe('platform');
  expect(campaignFormError({ ...ok, startDate: '2026-02-30' })).toBe('start_date');
  expect(campaignFormError({ ...ok, endDate: '2026-10-01' })).toBe('end_date');
  expect(campaignFormError({ ...ok, endDate: '' })).toBe('end_date');
  expect(campaignFormError({ ...ok, cost: '1e5' })).toBe('cost');
  expect(periodRange('7', '2026-11-30')).toEqual({ from: '2026-11-24', to: '2026-11-30' });
  expect(periodRange('month', '2026-11-30')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  expect(insightText({ kind: 'platform_gap', cheap: 'Google', dear: 'Facebook', ratio: 2 }, 'en')).toContain('2×');
  expect(insightText({ kind: 'no_campaign', share: 40 }, 'ar')).toContain('40%');
});
