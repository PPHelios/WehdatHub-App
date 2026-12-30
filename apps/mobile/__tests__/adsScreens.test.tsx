import React from 'react';
import { Platform } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Share from 'react-native-share';
import * as RNFS from '@dr.pogodin/react-native-fs';
import { ApiClientError } from '@wehdathub/shared';
import type { AdCompoundDetail, AdCompoundRow, AdSettings, UnitAd } from '@wehdathub/shared';
import { AdsCompoundScreen, AdsScreen } from '../src/screens/AdsScreens';
import { PrepareAdScreen } from '../src/screens/PrepareAdScreen';
import { MoreScreen } from '../src/screens/MoreScreen';
import { api } from '../src/api';
import { API_BASE_URL } from '../src/config';
import { useAuth } from '../src/auth';
import { usePrefs } from '../src/prefs';

const mockNavigate = jest.fn();
const mockRoute: { params: Record<string, unknown> | undefined } = { params: undefined };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), getState: () => ({ routeNames: ['Ads', 'AdsCompound'] }) }), useRoute: () => mockRoute }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({ api: { adCompounds: jest.fn(), adCompound: jest.fn(), saveAdCompound: jest.fn(), resetAdCompound: jest.fn(), adSettings: jest.fn(), saveAdStyle: jest.fn(), saveAdLogo: jest.fn(), unitAd: jest.fn(), unitAdCheck: jest.fn(), me: jest.fn() } }));
jest.mock('../src/usage', () => ({ ...jest.requireActual('../src/usage'), usage: jest.fn() }));
jest.mock('@dr.pogodin/react-native-fs', () => ({ PicturesDirectoryPath: '/pics', downloadFile: jest.fn(), scanFile: jest.fn().mockResolvedValue([]) }));
const mocked = api as unknown as Record<string, jest.Mock>;

const wrap = (ui: React.ReactElement, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) =>
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
const row = (id: string, over: Partial<AdCompoundRow> = {}): AdCompoundRow => ({ place_id: id, name_en: `C ${id}`, name_ar: `كمبوند ${id}`, district_en: null, district_ar: 'التجمع', ad_ready: true, units: 2, own: false, updated: false, ...over });
const settings = (over: Partial<AdSettings> = {}): AdSettings => ({
  blocks: [{ key: 'hook', on: true }, { key: 'intro', on: false }, { key: 'unit', on: true }],
  fixedBlocks: ['unit'],
  texts: { intro_ar: 'أهلا', intro_en: null, outro_ar: null, outro_en: null, bio_ar: null, bio_en: null, about_ar: null, about_en: null },
  limits: { intro_ar: 300, intro_en: 300, outro_ar: 300, outro_en: 300, bio_ar: 120, bio_en: 120, about_ar: 600, about_en: 600 },
  hashtags: ['#a'], logo: { position: 'br', size: 'm', opacity: 0.7 }, hasLogo: true, ...over,
});
const detail = (over: Partial<AdCompoundDetail> = {}): AdCompoundDetail => ({
  library: { place_id: 'pl1', name_en: 'Mivida', name_ar: 'ميفيدا', developer: 'Emaar', developer_ar: 'إعمار', district_en: null, district_ar: null, short_ar: 'وصف قصير', short_en: 'Short text', long_ar: null, long_en: null, hashtags: ['#mivida'], ad_ready: true, version: 2, updated_at: null, in_library: true },
  own: null, libraryUpdated: false, sampleUnit: 'A-1', ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockRoute.params = undefined;
  useAuth.setState({ token: 'tok' });
});

describe('Compounds tab', () => {
  test('lists our compounds with a badge per status, filters, searches and pages', async () => {
    mocked.adCompounds.mockImplementation(async (q: { page?: number; filter?: string }) => (q.page === 2
      ? { items: [row('p31')], page: 2, pages: 2, total: 31, filter: q.filter }
      : { items: [row('p1', { own: true, updated: true }), row('p2', { own: true }), row('p3'), row('p4', { ad_ready: false })], page: 1, pages: 2, total: 31, filter: q.filter }));
    await wrap(<AdsScreen />);
    await waitFor(() => expect(screen.getByTestId('ads-compound-p1')).toBeTruthy());
    expect(mocked.adCompounds).toHaveBeenCalledWith({ q: undefined, filter: 'ours', page: 1 });
    expect(screen.getByText('31 كمبوند')).toBeTruthy();
    expect(screen.getByText('وحدات هب حدّث الوصف')).toBeTruthy();
    expect(screen.getByText('وصف مخصص')).toBeTruthy(); // filter chip
    expect(screen.getByText('نسختنا')).toBeTruthy(); // p2's badge
    expect(screen.getAllByText('مفيش وصف')).toHaveLength(2);

    await fireEvent(screen.getByTestId('ads-compounds'), 'endReached');
    await waitFor(() => expect(screen.getByTestId('ads-compound-p31')).toBeTruthy());
    expect(mocked.adCompounds).toHaveBeenCalledWith({ q: undefined, filter: 'ours', page: 2 });

    await fireEvent.press(screen.getByText('الكل'));
    await waitFor(() => expect(mocked.adCompounds).toHaveBeenCalledWith({ q: undefined, filter: 'all', page: 1 }));
    await fireEvent.changeText(screen.getByTestId('ads-search'), ' ميف ');
    await waitFor(() => expect(mocked.adCompounds).toHaveBeenCalledWith({ q: 'ميف', filter: 'all', page: 1 }));

    await fireEvent.press(screen.getByTestId('ads-compound-p1'));
    expect(mockNavigate).toHaveBeenCalledWith('AdsCompound', { placeId: 'p1', name: 'كمبوند p1' });
  });

  test('no linked compounds says so', async () => {
    mocked.adCompounds.mockResolvedValue({ items: [], page: 1, pages: 1, total: 0, filter: 'ours' });
    await wrap(<AdsScreen />);
    await waitFor(() => expect(screen.getByTestId('ads-empty')).toBeTruthy());
    expect(screen.getByText(/مفيش وحدات مربوطة بكمبوند/)).toBeTruthy();
  });
});

describe('Compound detail', () => {
  beforeEach(() => { mockRoute.params = { placeId: 'pl1', name: 'ميفيدا' }; });

  test('copies the Wehdat Hub text into ours, saves it and shows the warnings', async () => {
    mocked.adCompound.mockResolvedValue(detail());
    mocked.saveAdCompound.mockResolvedValue({ warnings: { short_ar: [{ kind: 'phone', start: 0, end: 4 }] } });
    await wrap(<AdsCompoundScreen />);
    await waitFor(() => expect(screen.getByTestId('ads-library')).toBeTruthy());
    expect(screen.getByText('Short text')).toBeTruthy();
    expect(screen.getByTestId('ads-field-short_ar').props.value).toBe('');
    expect(screen.queryByTestId('ads-reset')).toBeNull();
    await fireEvent.press(screen.getByTestId('ads-copy-library'));
    expect(screen.getByTestId('ads-field-short_ar').props.value).toBe('وصف قصير');
    expect(screen.getByTestId('ads-field-hashtags').props.value).toBe('#mivida');
    await act(async () => { fireEvent.press(screen.getByTestId('ads-save-compound')); });
    await waitFor(() => expect(mocked.saveAdCompound).toHaveBeenCalledWith('pl1', { short_ar: 'وصف قصير', short_en: 'Short text', long_ar: '', long_en: '', hashtags: '#mivida' }));
    await waitFor(() => expect(screen.getByTestId('ad-warnings')).toBeTruthy());
    expect(screen.getByTestId('ad-mark').props.children).toBe('وصف ');
  });

  test('a 422 too_long is shown on its field, and empty under the form', async () => {
    mocked.adCompound.mockResolvedValue(detail());
    mocked.saveAdCompound.mockRejectedValueOnce(new ApiClientError(422, 'too_long', null, { field: 'long_ar' }));
    await wrap(<AdsCompoundScreen />);
    await waitFor(() => expect(screen.getByTestId('ads-save-compound')).toBeTruthy());
    await act(async () => { fireEvent.press(screen.getByTestId('ads-save-compound')); });
    await waitFor(() => expect(screen.getByTestId('ads-error-long_ar')).toBeTruthy());
    expect(screen.getByText('فيه نص أطول من المسموح.')).toBeTruthy();
    mocked.saveAdCompound.mockRejectedValueOnce(new ApiClientError(422, 'empty', null, { field: null }));
    await act(async () => { fireEvent.press(screen.getByTestId('ads-save-compound')); });
    await waitFor(() => expect(screen.getByTestId('ads-error')).toBeTruthy());
    expect(screen.getByText('اكتب وصف واحد على الأقل.')).toBeTruthy();
    expect(screen.queryByTestId('ads-error-long_ar')).toBeNull();
  });

  test('our version: "updated" banner, reset after confirming, and the ad link', async () => {
    mocked.adCompound.mockResolvedValue(detail({ own: { short_ar: 'نسختنا', short_en: null, long_ar: null, long_en: null, hashtags: [], based_on_version: 1, review: null, updated_at: null }, libraryUpdated: true }));
    mocked.resetAdCompound.mockResolvedValue({ ok: true, removed: true });
    await wrap(<AdsCompoundScreen />);
    await waitFor(() => expect(screen.getByTestId('ads-lib-updated')).toBeTruthy());
    expect(screen.getByTestId('ads-field-short_ar').props.value).toBe('نسختنا');
    await fireEvent.press(screen.getByTestId('ads-reset'));
    expect(mocked.resetAdCompound).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(screen.getByTestId('ads-reset-confirm')); });
    await waitFor(() => expect(mocked.resetAdCompound).toHaveBeenCalledWith('pl1'));
    await waitFor(() => expect(screen.getByTestId('ads-field-short_ar').props.value).toBe(''));
    await fireEvent.press(screen.getByTestId('ads-try-ad'));
    expect(mockNavigate).toHaveBeenCalledWith('PrepareAd', { code: 'A-1' });
  });
});

describe('Ad style tab', () => {
  test('▲/▼ change the order, the unit facts stay on, and save sends it all', async () => {
    mockRoute.params = { initialTab: 'style' };
    mocked.adSettings.mockResolvedValue(settings());
    mocked.saveAdStyle.mockResolvedValue({ ok: true, warnings: { intro_ar: [{ kind: 'phone', start: 0, end: 2 }] } });
    await wrap(<AdsScreen />);
    await waitFor(() => expect(screen.getByTestId('ads-block-intro')).toBeTruthy());
    expect(screen.getByTestId('ads-block-on-unit').props.disabled).toBe(true);
    expect(screen.getByTestId('ads-block-on-unit').props.value).toBe(true);
    await fireEvent.press(screen.getByTestId('ads-block-up-intro'));
    await fireEvent(screen.getByTestId('ads-block-on-intro'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('ads-block-down-hook'));
    await fireEvent.changeText(screen.getByTestId('ads-style-outro_en'), 'Call us');
    await act(async () => { fireEvent.press(screen.getByTestId('ads-save-style')); });
    await waitFor(() => expect(mocked.saveAdStyle).toHaveBeenCalled());
    const body = mocked.saveAdStyle.mock.calls[0][0];
    expect(body.blocks).toEqual([{ key: 'intro', on: true }, { key: 'unit', on: true }, { key: 'hook', on: true }]);
    expect(body).toMatchObject({ intro_ar: 'أهلا', outro_en: 'Call us', hashtags: '#a' });
    await waitFor(() => expect(screen.getByTestId('ad-warnings')).toBeTruthy());
  });
});

describe('Logo tab', () => {
  beforeEach(() => { mockRoute.params = { initialTab: 'logo' }; });

  test('chips change the preview (with the token) and save sends the percent', async () => {
    mocked.adSettings.mockResolvedValue(settings());
    mocked.saveAdLogo.mockResolvedValue({ ok: true, logo: { position: 'tl', size: 'm', opacity: 0.5 } });
    await wrap(<AdsScreen />);
    await waitFor(() => expect(screen.getByTestId('ads-logo-preview')).toBeTruthy());
    const src = () => screen.getByTestId('ads-logo-preview').props.source;
    expect(src().uri).toBe(`${API_BASE_URL}/api/v1/ads/logo-preview?position=br&size=m&opacity=70`);
    expect(src().headers).toEqual({ Authorization: 'Bearer tok' });
    await fireEvent.press(screen.getByText('فوق شمال'));
    await fireEvent.press(screen.getByText('50%'));
    expect(src().uri).toBe(`${API_BASE_URL}/api/v1/ads/logo-preview?position=tl&size=m&opacity=50`);
    await act(async () => { fireEvent.press(screen.getByTestId('ads-save-logo')); });
    await waitFor(() => expect(mocked.saveAdLogo).toHaveBeenCalledWith({ position: 'tl', size: 'm', opacity: 50 }));
  });

  test('no logo yet: an empty view, never a Settings link', async () => {
    mocked.adSettings.mockResolvedValue(settings({ hasLogo: false }));
    await wrap(<AdsScreen />);
    await waitFor(() => expect(screen.getByText('لسه مفيش لوجو للشركة')).toBeTruthy());
    expect(screen.queryByTestId('ads-logo-preview')).toBeNull();
    await fireEvent.press(screen.getByTestId('empty-action'));
    expect(mockNavigate).not.toHaveBeenCalledWith('Settings');
  });
});

describe('More menu', () => {
  const nav = (role: string) => ({ role, tabs: [], groups: [{ key: 'listings', label: { ar: '', en: '' }, items: role === 'manager' || role === 'owner' ? [{ key: 'ads', app: 'Ads', icon: 'send', label: { ar: 'الإعلانات', en: 'Ads' }, web: '/app/ads', onBar: false }] : [] }] });
  const rights = (r: Partial<Record<string, boolean>>) => ({ addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: false, manager: false, agencyOwner: false, dataEntry: false, teamLead: false, ...r });
  test.each([
    ['manager', rights({ manager: true }), true],
    ['owner', rights({ manager: true, agencyOwner: true }), true],
    ['team_lead', rights({ teamLead: true, team: true }), false],
    ['broker', rights({}), false],
    ['data_entry', rights({ dataEntry: true, leads: false }), false],
  ])('%s: Ads in More = %s', async (role, r, shown) => {
    useAuth.setState({ status: 'signedIn', broker: { id: 'b1', name: 'B', role, lang: 'ar' } as never });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['me'], { rights: r, workspace: { tier: 'team', mode: 'team', members: 3, solo: false, teamStyle: 'shared', analytics: true }, nav: nav(role) });
    const onOpen = jest.fn();
    await wrap(<MoreScreen onOpen={onOpen} />, client);
    expect(Boolean(screen.queryByTestId('hub-ads'))).toBe(shown);
    if (shown) {
      await fireEvent.press(screen.getByTestId('hub-ads'));
      expect(onOpen).toHaveBeenCalledWith('Ads');
    }
  });
});

describe('Prepare ad fixes', () => {
  const post = (over: Partial<UnitAd> = {}): UnitAd => ({
    text: 'نص', parts: [{ lang: 'ar', title: null, text: 'نص' }], format: 'post', hashtags: [],
    options: { platform: 'facebook', lang: 'ar', price: 'show', contact: 'me', logo: false, hooks: [] }, hooks: [], warnings: [],
    photos: [{ id: 'p1', url: '/api/v1/units/A-1/ad/photos/p1' }], hasLogo: false, maxPhotos: 10, fit: 'square', canEditAgency: false, compoundPlaceId: null, ...over,
  });
  class FakeReader {
    result: string | null = null;
    onloadend: (() => void) | null = null;
    readAsDataURL() { this.result = 'data:image/jpeg;base64,AA'; this.onloadend?.(); }
  }
  const asGlobal = globalThis as unknown as { FileReader: unknown; fetch: jest.Mock };
  beforeEach(() => {
    mockRoute.params = { code: 'A-1' };
    usePrefs.setState({ adPrefs: {}, photoLogo: false });
    mocked.unitAdCheck.mockResolvedValue({ warnings: [] });
    asGlobal.FileReader = FakeReader;
    asGlobal.fetch = jest.fn().mockResolvedValue({ headers: { get: () => 'image/jpeg' }, blob: async () => ({}) });
  });

  test('Android: when Pictures refuses the photos, the share sheet opens instead', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      (RNFS.downloadFile as jest.Mock).mockImplementation(() => ({ promise: Promise.reject(new Error('EACCES')) }));
      mocked.unitAd.mockResolvedValue(post());
      await wrap(<PrepareAdScreen />);
      await waitFor(() => expect(screen.getByTestId('ad-save')).toBeTruthy());
      await act(async () => { fireEvent.press(screen.getByTestId('ad-save')); });
      await waitFor(() => expect(Share.open).toHaveBeenCalledTimes(1));
      expect(RNFS.downloadFile).toHaveBeenCalled();
    } finally {
      Platform.OS = os;
    }
  });

  test('managers get an "Ad style" link when the unit has no compound', async () => {
    mocked.unitAd.mockResolvedValue(post({ canEditAgency: true }));
    await wrap(<PrepareAdScreen />);
    await waitFor(() => expect(screen.getByTestId('ad-edit-style')).toBeTruthy());
    expect(screen.queryByTestId('ad-edit-compound')).toBeNull();
    await fireEvent.press(screen.getByTestId('ad-edit-style'));
    expect(mockNavigate).toHaveBeenCalledWith('Ads', { initialTab: 'style' });
  });

  test('brokers get neither link', async () => {
    mocked.unitAd.mockResolvedValue(post());
    await wrap(<PrepareAdScreen />);
    await waitFor(() => expect(screen.getByTestId('ad-save')).toBeTruthy());
    expect(screen.queryByTestId('ad-edit-style')).toBeNull();
    expect(screen.queryByTestId('ad-edit-compound')).toBeNull();
  });
});
