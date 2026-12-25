import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AdSettings, UnitAd } from '@wehdathub/shared';
import { AdsScreen } from '../src/screens/AdsScreens';
import { PrepareAdScreen } from '../src/screens/PrepareAdScreen';
import { sharePhotos } from '../src/sharePhotos';
import { toast } from '../src/components/Toast';
import { api } from '../src/api';
import { useAuth } from '../src/auth';
import { usePrefs } from '../src/prefs';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), getState: () => ({ routeNames: ['Ads'] }) }), useRoute: () => ({ params: { code: 'A-1', initialTab: 'logo' } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({ api: { unitAd: jest.fn(), unitAdCheck: jest.fn(), adSettings: jest.fn(), saveAdLogo: jest.fn(), uploadLogo: jest.fn(), me: jest.fn() } }));
jest.mock('../src/components/Toast', () => ({ toast: jest.fn() }));
jest.mock('@dr.pogodin/react-native-fs', () => ({ PicturesDirectoryPath: '/pics', downloadFile: jest.fn(), scanFile: jest.fn() }));
const mocked = api as unknown as Record<string, jest.Mock>;
const asGlobal = globalThis as unknown as { FileReader: unknown; fetch: jest.Mock };

const post = (text: string, over: Partial<UnitAd> = {}): UnitAd => ({
  text, parts: [{ lang: 'ar', title: null, text }], format: 'post', hashtags: [],
  options: { platform: 'facebook', lang: 'ar', price: 'show', contact: 'me', logo: false, hooks: [] },
  hooks: [], warnings: [], photos: [], hasLogo: true, maxPhotos: 10, fit: 'square', canEditAgency: true, compoundPlaceId: null, ...over,
});
const settings = (over: Partial<AdSettings> = {}): AdSettings => ({
  blocks: [], fixedBlocks: [], texts: { intro_ar: null, intro_en: null, outro_ar: null, outro_en: null, bio_ar: null, bio_en: null, about_ar: null, about_en: null },
  limits: { intro_ar: 300, intro_en: 300, outro_ar: 300, outro_en: 300, bio_ar: 120, bio_en: 120, about_ar: 600, about_en: 600 },
  hashtags: [], logo: { position: 'br', size: 'm', opacity: 0.7 }, hasLogo: false, ...over,
});
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  usePrefs.setState({ adPrefs: {} });
  useAuth.setState({ token: 'tok' });
  mocked.unitAdCheck.mockResolvedValue({ warnings: [] });
});

test('an edited ad text is kept when an option changes, with the new text one tap away', async () => {
  mocked.unitAd.mockImplementation(async (_c: string, o: { price?: string }) => post(o.price === 'down' ? 'بالمقدم' : 'بالسعر', { options: { platform: 'facebook', lang: 'ar', price: (o.price ?? 'show') as 'show', contact: 'me', logo: false, hooks: [] } }));
  await wrap(<PrepareAdScreen />);
  await waitFor(() => expect(screen.getByTestId('ad-text').props.value).toBe('بالسعر'));
  await fireEvent.changeText(screen.getByTestId('ad-text'), 'كلامي أنا');
  await fireEvent.press(screen.getByText('المقدم بس'));
  await waitFor(() => expect(screen.getByTestId('ad-use-new')).toBeTruthy(), { timeout: 3000 });
  expect(screen.getByTestId('ad-text').props.value).toBe('كلامي أنا');
  await fireEvent.press(screen.getByTestId('ad-use-new'));
  expect(screen.getByTestId('ad-text').props.value).toBe('بالمقدم');
  await fireEvent.press(screen.getByTestId('ad-logo-settings'));
  expect(mockNavigate).toHaveBeenCalledWith('Ads', { initialTab: 'logo' });
});

test('the logo tab offers the upload to the owner only', async () => {
  mocked.adSettings.mockResolvedValue(settings({ canUploadLogo: true }));
  const first = await wrap(<AdsScreen />);
  await waitFor(() => expect(screen.getByTestId('empty-action')).toBeTruthy());
  await first.unmount();
  mocked.adSettings.mockResolvedValue(settings({ canUploadLogo: false }));
  await wrap(<AdsScreen />);
  await waitFor(() => expect(screen.getByText('صاحب الشركة بس يقدر يرفع اللوجو. اطلب منه يضيفه.')).toBeTruthy());
  expect(screen.queryByText('رفع اللوجو')).toBeNull();
});

test('a photo that came without the asked logo is said', async () => {
  asGlobal.FileReader = class { result = 'data:image/jpeg;base64,AA'; onloadend: (() => void) | null = null; readAsDataURL() { this.onloadend?.(); } };
  asGlobal.fetch = jest.fn().mockResolvedValue({ headers: { get: (k: string) => (k === 'x-logo' ? 'missing' : 'image/jpeg') }, blob: async () => ({}) });
  await act(async () => { await sharePhotos(['https://x/p'], '', 'unit_share', {}, { Authorization: 'Bearer tok' }); });
  expect(toast).toHaveBeenCalledWith('ما قدرناش نضيف لوجو الشركة على الصور.', true);
});
