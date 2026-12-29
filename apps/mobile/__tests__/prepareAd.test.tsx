import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Share from 'react-native-share';
import Clipboard from '@react-native-clipboard/clipboard';
import type { UnitAd } from '@wehdathub/shared';
import { API_BASE_URL } from '../src/config';
import { PrepareAdScreen } from '../src/screens/PrepareAdScreen';
import { UnitScreen } from '../src/screens/UnitScreen';
import { ShareMessageModal } from '../src/components/ShareMessageModal';
import { api } from '../src/api';
import { useAuth } from '../src/auth';
import { usePrefs } from '../src/prefs';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), getState: () => ({ routeNames: ['AdsCompound'] }) }), useRoute: () => ({ params: { code: 'A-1' } }) }));
jest.mock('../src/api', () => ({ api: { unitAd: jest.fn(), unitAdCheck: jest.fn(), unit: jest.fn(), unitContact: jest.fn(), me: jest.fn(), unitMessage: jest.fn() } }));
jest.mock('@dr.pogodin/react-native-fs', () => ({ PicturesDirectoryPath: '/pics', downloadFile: jest.fn(() => ({ promise: Promise.resolve({ statusCode: 200 }) })), scanFile: jest.fn().mockResolvedValue([]) }));
const mocked = api as unknown as Record<string, jest.Mock>;
const shareOpen = Share.open as jest.Mock;

class FakeReader {
  result: string | null = null;
  onloadend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL() { this.result = 'data:image/jpeg;base64,AA'; this.onloadend?.(); }
}
const asGlobal = globalThis as unknown as { FileReader: unknown; fetch: jest.Mock };

const post = (over: Partial<UnitAd> = {}): UnitAd => ({
  text: 'شقة في ميفيدا', parts: [{ lang: 'ar', title: null, text: 'شقة في ميفيدا' }], format: 'post', hashtags: [],
  options: { platform: 'facebook', lang: 'ar', price: 'show', contact: 'me', logo: false, hooks: [] },
  hooks: [{ key: 'ready', ar: 'استلام فوري', en: 'Ready to move' }], warnings: [],
  photos: [{ id: 'p1', url: '/api/v1/units/A-1/ad/photos/p1?fit=square' }, { id: 'p2', url: '/api/v1/units/A-1/ad/photos/p2?fit=square' }],
  hasLogo: true, maxPhotos: 10, fit: 'square', canEditAgency: false, compoundPlaceId: null, ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  usePrefs.setState({ adPrefs: {}, photoLogo: false });
  useAuth.setState({ token: 'tok' });
  asGlobal.FileReader = FakeReader;
  asGlobal.fetch = jest.fn().mockResolvedValue({ headers: { get: () => 'image/jpeg' }, blob: async () => ({}) });
  mocked.unitAdCheck.mockResolvedValue({ warnings: [] });
});
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

test('choices are remembered per platform and asked for again next time', async () => {
  mocked.unitAd.mockImplementation(async (_c: string, o: { platform?: string; price?: string }) => post({ options: { platform: (o.platform ?? 'facebook') as 'facebook', lang: 'ar', price: (o.price ?? 'show') as 'show', contact: 'me', logo: false, hooks: [] } }));
  const first = await wrap(<PrepareAdScreen />);
  await waitFor(() => expect(screen.getByTestId('ad-text')).toBeTruthy());
  await fireEvent.press(screen.getByText('دوبيزل'));
  await waitFor(() => expect(mocked.unitAd).toHaveBeenLastCalledWith('A-1', { platform: 'dubizzle' }));
  await fireEvent.press(screen.getByText('المقدم بس'));
  await waitFor(() => expect(usePrefs.getState().adPrefs).toMatchObject({ last: 'dubizzle', dubizzle: { price: 'down' } }));
  await first.unmount();
  mocked.unitAd.mockClear();
  await wrap(<PrepareAdScreen />);
  await waitFor(() => expect(mocked.unitAd).toHaveBeenCalledWith('A-1', expect.objectContaining({ platform: 'dubizzle', price: 'down' })));
});

test('hooks come only from the server list', async () => {
  usePrefs.setState({ adPrefs: { last: 'facebook', facebook: { lang: 'ar', price: 'show', contact: 'me', logo: false, hooks: ['made_up'] } } });
  mocked.unitAd.mockResolvedValue(post());
  await wrap(<PrepareAdScreen />);
  await waitFor(() => expect(screen.getByTestId('ad-hook-ready')).toBeTruthy());
  expect(screen.queryByTestId('ad-hook-made_up')).toBeNull();
  await fireEvent.press(screen.getByTestId('ad-hook-ready'));
  await waitFor(() => expect(mocked.unitAd).toHaveBeenLastCalledWith('A-1', expect.objectContaining({ hooks: ['ready'] })));
});

test('a listing shows a title and a description per language, each copied on its own', async () => {
  mocked.unitAd.mockResolvedValue(post({ format: 'listing', text: 'all', parts: [{ lang: 'ar', title: 'شقة 3 غرف', text: 'وصف عربي' }, { lang: 'en', title: '3-bed flat', text: 'English text' }] }));
  await wrap(<PrepareAdScreen />);
  await waitFor(() => expect(screen.getByTestId('ad-part-en')).toBeTruthy());
  expect(screen.getByTestId('ad-title_ar').props.value).toBe('شقة 3 غرف');
  expect(screen.getByTestId('ad-text_en').props.value).toBe('English text');
  expect(screen.queryByTestId('ad-copy-text')).toBeNull();
  await fireEvent.press(screen.getByTestId('ad-copy-title-en'));
  expect(Clipboard.setString).toHaveBeenLastCalledWith('3-bed flat');
  await fireEvent.press(screen.getByTestId('ad-copy-description-ar'));
  expect(Clipboard.setString).toHaveBeenLastCalledWith('وصف عربي');
  // A listing's warnings are checked per title and description.
  await waitFor(() => expect(mocked.unitAdCheck).toHaveBeenCalledTimes(4), { timeout: 3000 });
});

test('warnings show the marked parts, and refresh after typing', async () => {
  mocked.unitAd.mockResolvedValue(post({ text: 'كلمني 01012345678 دلوقتي', warnings: [{ kind: 'phone', start: 6, end: 17 }] }));
  await wrap(<PrepareAdScreen />);
  await waitFor(() => expect(screen.getByTestId('ad-warnings')).toBeTruthy());
  expect(screen.getByTestId('ad-mark').props.children).toBe('01012345678');
  expect(screen.getByText('رقم تليفون')).toBeTruthy();
  mocked.unitAdCheck.mockResolvedValue({ warnings: [] });
  await fireEvent.changeText(screen.getByTestId('ad-text'), 'كلمني دلوقتي');
  await waitFor(() => expect(mocked.unitAdCheck).toHaveBeenCalledWith('A-1', 'كلمني دلوقتي'), { timeout: 3000 });
  await waitFor(() => expect(screen.queryByTestId('ad-warnings')).toBeNull());
});

test('Share sends the picked photos and the text through the share sheet, with the token, and copies the text first', async () => {
  mocked.unitAd.mockResolvedValue(post());
  await wrap(<PrepareAdScreen />);
  await waitFor(() => expect(screen.getByTestId('ad-share')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('ad-photo-p1')); // unpick the cover: p2 is now first
  await act(async () => { fireEvent.press(screen.getByTestId('ad-share')); });
  await waitFor(() => expect(shareOpen).toHaveBeenCalledTimes(1));
  expect(asGlobal.fetch).toHaveBeenCalledWith(`${API_BASE_URL}/api/v1/units/A-1/ad/photos/p2?fit=square`, { headers: { Authorization: 'Bearer tok' } });
  expect(asGlobal.fetch).toHaveBeenCalledTimes(1);
  expect(shareOpen.mock.calls[0][0].message).toBe('شقة في ميفيدا');
  expect(Clipboard.setString).toHaveBeenCalledWith('شقة في ميفيدا');
});

test('the compound link shows for managers when the unit has a compound', async () => {
  mocked.unitAd.mockResolvedValue(post({ canEditAgency: true, compoundPlaceId: 'pl1' }));
  await wrap(<PrepareAdScreen />);
  await waitFor(() => expect(screen.getByTestId('ad-edit-compound')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('ad-edit-compound'));
  expect(mockNavigate).toHaveBeenCalledWith('AdsCompound', { placeId: 'pl1', name: 'A-1' });
});

test('offline shows a retry view', async () => {
  mocked.unitAd.mockRejectedValue(Object.assign(new Error('0 network'), { status: 0, code: 'network' }));
  await wrap(<PrepareAdScreen />);
  await waitFor(() => expect(screen.getAllByText(/جرب تاني|حاول تاني|Retry|تاني/).length).toBeGreaterThan(0));
});

const unit = { id: 'u1', code: 'A-1', status: 'active', compound: 'Mivida', price: 9000000, bedrooms: 3, bathrooms: 2, area: 150, district: null, city: null, finishing: null, furnishing: null, features: [], images: [] };
const me = (dataEntry: boolean) => ({ rights: { addUnits: true, editUnits: true, leads: !dataEntry, search: true, team: false, owners: false, manager: false, agencyOwner: false, dataEntry, teamLead: false }, agency: { logoUrl: null } });

test.each([[false, true], [true, false]])('unit screen: data entry %s → Prepare ad button shown %s', async (dataEntry, shown) => {
  mocked.unit.mockResolvedValue(unit);
  mocked.unitContact.mockRejectedValue(new Error('hidden'));
  mocked.me.mockResolvedValue(me(dataEntry));
  await wrap(<UnitScreen code="A-1" />);
  await waitFor(() => expect(screen.getByTestId('share-link')).toBeTruthy());
  await waitFor(() => expect(mocked.me).toHaveBeenCalled());
  await act(async () => undefined);
  await fireEvent.press(screen.getByTestId('unit-more'));
  expect(Boolean(screen.queryByTestId('unit-prepare-ad'))).toBe(shown);
});

test('unit screen: no Prepare ad button on a sold unit', async () => {
  mocked.unit.mockResolvedValue({ ...unit, status: 'sold' });
  mocked.unitContact.mockRejectedValue(new Error('hidden'));
  mocked.me.mockResolvedValue(me(false));
  await wrap(<UnitScreen code="A-1" />);
  await fireEvent.press(await screen.findByTestId('unit-more'));
  expect(screen.queryByTestId('unit-prepare-ad')).toBeNull();
  // A sold unit has no client link either (the server refuses one).
  expect(screen.queryByTestId('share-link')).toBeNull();
});

test('share message: the logo switch shows only with an agency logo, is remembered, and goes to onSend', async () => {
  mocked.unitMessage.mockResolvedValue({ message: 'A-1 · 9,000,000' });
  const onSend = jest.fn();
  const view = await wrap(<ShareMessageModal visible code="A-1" startLang="ar" lang="ar" onSend={onSend} onCancel={() => undefined} />);
  await waitFor(() => expect(screen.getByTestId('msg-text').props.value).toBe('A-1 · 9,000,000'));
  expect(screen.queryByTestId('msg-logo')).toBeNull();
  await view.unmount();
  await wrap(<ShareMessageModal visible code="A-1" startLang="ar" lang="ar" hasLogo onSend={onSend} onCancel={() => undefined} />);
  await waitFor(() => expect(screen.getByTestId('msg-text').props.value).toBe('A-1 · 9,000,000'));
  await fireEvent(screen.getByTestId('msg-logo'), 'valueChange', true);
  expect(usePrefs.getState().photoLogo).toBe(true);
  await act(async () => { fireEvent.press(screen.getByTestId('msg-send')); });
  expect(onSend).toHaveBeenCalledWith('A-1 · 9,000,000', true);
});

test('unit share with the logo on fetches the branded photos with the token', async () => {
  usePrefs.setState({ photoLogo: true });
  mocked.unit.mockResolvedValue({ ...unit, images: [{ id: 'i1', url: 'https://x/1.jpg', position: 0 }] });
  mocked.unitContact.mockRejectedValue(new Error('hidden'));
  mocked.me.mockResolvedValue({ ...me(false), agency: { logoUrl: 'https://x/logo.png' } });
  mocked.unitMessage.mockResolvedValue({ message: 'hi' });
  await wrap(<UnitScreen code="A-1" />);
  await waitFor(() => expect(mocked.me).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByTestId('share-unit')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('share-unit'));
  await waitFor(() => expect(screen.getByTestId('msg-logo').props.value).toBe(true));
  await waitFor(() => expect(screen.getByTestId('msg-text').props.value).toBe('hi'));
  await act(async () => { fireEvent.press(screen.getByTestId('msg-send')); });
  await waitFor(() => expect(shareOpen).toHaveBeenCalledTimes(1));
  expect(asGlobal.fetch).toHaveBeenCalledWith(`${API_BASE_URL}/api/v1/units/A-1/ad/photos/i1?logo=1`, { headers: { Authorization: 'Bearer tok' } });
});
