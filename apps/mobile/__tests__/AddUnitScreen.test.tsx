import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError, COLORS } from '@wehdathub/shared';
import { AddUnitScreen } from '../src/screens/AddUnitScreen';
import { api } from '../src/api';
import * as draft from '../src/draft';
import { emeraldSurfaces, themeFor } from '../src/theme';
import { usePrefs } from '../src/prefs';

jest.mock('../src/api', () => ({ api: { extractUnit: jest.fn(), reviewUnit: jest.fn(), createUnit: jest.fn(), placeBox: jest.fn(), placeBoxResolve: jest.fn(), placeSuggest: jest.fn() } }));
const mockReplace = jest.fn();
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ replace: mockReplace }), useRoute: () => ({ params: undefined }) }));
jest.mock('../src/voice', () => ({ ensureMic: jest.fn().mockResolvedValue(true), startRecording: jest.fn(), stopRecording: jest.fn(), cancelRecording: jest.fn() }));
const m = api as unknown as { extractUnit: jest.Mock; reviewUnit: jest.Mock; createUnit: jest.Mock; placeBox: jest.Mock };

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AddUnitScreen /></QueryClientProvider>);
beforeEach(async () => {
  jest.clearAllMocks();
  m.reviewUnit.mockResolvedValue({ ok: true, blockers: [], warnings: [], duplicate: null });
  await draft.clearDraft();
});
afterEach(() => usePrefs.setState({ appearance: 'system' }));

test('a pasted message fills the fields', async () => {
  m.extractUnit.mockResolvedValue({ fields: { property_type: 'apartment', bedrooms: '3', area_value: '150' } });
  await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida' }, photos: [], describe: '' });
  await wrap();
  await fireEvent.changeText(screen.getByTestId('describe'), 'شقة 3 غرف');
  await fireEvent.press(screen.getByTestId('fill'));
  await waitFor(() => expect(screen.getByTestId('f-bedrooms').props.value).toBe('3'));
});

test('with AI credits used up, the quick reader still fills the fields and says so', async () => {
  m.extractUnit.mockRejectedValue(new ApiClientError(402, 'ai_blocked', null, { error: 'ai_blocked', fallback: true, message: 'Credits are used up. The quick reader filled what it could: check every field.', fields: { property_type: 'apartment', bedrooms: '3' } }));
  await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida' }, photos: [], describe: '' });
  await wrap();
  await fireEvent.changeText(screen.getByTestId('describe'), 'شقة 3 غرف');
  await fireEvent.press(screen.getByTestId('fill'));
  await waitFor(() => expect(screen.getByTestId('f-bedrooms').props.value).toBe('3'));
  expect(screen.getByText(/quick reader filled/)).toBeTruthy();
});

test('review blockers list what is missing; Save then says so next to the button and marks the field', async () => {
  usePrefs.setState({ appearance: 'light' });
  m.reviewUnit.mockResolvedValue({ ok: false, blockers: [{ field: 'area_value', label: 'Area' }], warnings: [], duplicate: null });
  await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida' }, photos: [], describe: '' });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('blockers')).toBeTruthy());
  expect(screen.getByText('• Area')).toBeTruthy();
  expect(screen.queryByTestId('save-summary')).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('f-area_value').props.style).borderColor).not.toBe(COLORS.light.bad);
  await fireEvent.press(screen.getByTestId('save-unit'));
  expect(screen.getByTestId('save-summary')).toBeTruthy();
  expect(screen.getByText(/1 missing|ناقص 1/)).toBeTruthy();
  expect(StyleSheet.flatten(screen.getByTestId('f-area_value').props.style).borderColor).toBe(COLORS.light.bad);
  await fireEvent.press(screen.getByTestId('save-summary'));
  expect(m.createUnit).not.toHaveBeenCalled();
  m.reviewUnit.mockResolvedValue({ ok: true, blockers: [], warnings: [], duplicate: null });
  await fireEvent.changeText(screen.getByTestId('f-area_value'), '150');
  await waitFor(() => expect(screen.queryByTestId('blockers')).toBeNull());
  expect(screen.queryByTestId('save-summary')).toBeNull();
});

test('one "before save" box sits below the form; tapping a missing row marks it and scrolls to it, and warnings wait', async () => {
  usePrefs.setState({ appearance: 'light' });
  const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
  m.reviewUnit.mockResolvedValue({ ok: false, blockers: [{ field: 'area_value', label: 'Area' }], warnings: [{ field: 'price_value', text: 'Check the price' }], duplicate: null });
  await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida' }, photos: [], describe: '' });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('blockers')).toBeTruthy());
  expect(screen.getByText(/Before you save|قبل الحفظ/)).toBeTruthy();
  expect(screen.queryByTestId('warnings')).toBeNull();
  expect(screen.queryByTestId('ack')).toBeNull();
  // The box comes after the last form field, not above step 1.
  const ids: string[] = [];
  const walk = (n: unknown) => { const x = n as { props?: { testID?: string }; children?: unknown[] } | string | null; if (!x || typeof x === 'string') return; if (x.props?.testID) ids.push(x.props.testID); x.children?.forEach(walk); };
  walk(screen.toJSON());
  expect(ids.indexOf('before-save')).toBeGreaterThan(ids.indexOf('f-area_value'));
  expect(ids.indexOf('before-save')).toBeGreaterThan(ids.indexOf('describe'));
  const row = screen.getByTestId('missing-area_value');
  expect(row.props.accessibilityRole ?? row.props.role).toBe('button');
  scrollTo.mockClear();
  await fireEvent.press(row);
  expect(scrollTo).toHaveBeenCalled();
  expect(StyleSheet.flatten(screen.getByTestId('f-area_value').props.style).borderColor).toBe(COLORS.light.bad);
  m.reviewUnit.mockResolvedValue({ ok: true, blockers: [], warnings: [{ field: 'price_value', text: 'Check the price' }], duplicate: null });
  await fireEvent.changeText(screen.getByTestId('f-area_value'), '150');
  await waitFor(() => expect(screen.getByTestId('warnings')).toBeTruthy());
  expect(screen.queryByTestId('blockers')).toBeNull();
  expect(screen.getByTestId('ack')).toBeTruthy();
  scrollTo.mockRestore();
});

test('a rule blocker (villa built-up area) marks the input that fixes it', async () => {
  usePrefs.setState({ appearance: 'light' });
  m.reviewUnit.mockResolvedValue({ ok: false, blockers: [{ field: 'bua', label: 'Built-up area' }], warnings: [], duplicate: null });
  await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida' }, photos: [], describe: '' });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('blockers')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('save-unit'));
  expect(StyleSheet.flatten(screen.getByTestId('f-area_value').props.style).borderColor).toBe(COLORS.light.bad);
});

test('warnings require acknowledgement, and changing the form clears it', async () => {
  m.reviewUnit.mockResolvedValue({ ok: true, blockers: [], warnings: [{ field: 'price_value', text: 'Check the price' }], duplicate: null });
  await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida' }, photos: [], describe: '' });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('warnings')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('save-unit'));
  expect(screen.getByText(/Check the notes and confirm|راجع الملاحظات وأكدها/)).toBeTruthy();
  expect(m.createUnit).not.toHaveBeenCalled();
  await fireEvent(screen.getByTestId('ack'), 'valueChange', true);
  expect(screen.queryByTestId('save-summary')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('f-price_value'), '9500000');
  await waitFor(() => expect(screen.getByTestId('warnings')).toBeTruthy());
  await waitFor(() => expect(screen.getByTestId('save-summary')).toBeTruthy());
});

test('a duplicate asks before saving again', async () => {
  m.createUnit.mockRejectedValueOnce(new ApiClientError(409, 'duplicate'));
  m.reviewUnit.mockResolvedValueOnce({ ok: true, blockers: [], warnings: [], duplicate: null });
  m.reviewUnit.mockResolvedValue({ ok: true, blockers: [], warnings: [], duplicate: 'NH-V12' });
  m.createUnit.mockResolvedValueOnce({ code: 'NH-V13', photos: 0, photosFailed: 0 });
  await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida' }, photos: [], describe: '' });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('save-unit')).toBeEnabled());
  await fireEvent.press(screen.getByTestId('save-unit'));
  await waitFor(() => expect(screen.getByTestId('duplicate')).toBeTruthy());
  await fireEvent.press(screen.getByText(/Save anyway|احفظ برضه/));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('Unit', { code: 'NH-V13' }));
  expect(m.createUnit.mock.calls[1][0]).toMatchObject({ force: '1' });
});

test('a saved draft comes back when the screen opens again, with its place as the chip', async () => {
  await draft.saveDraft({ fields: { listing_type: 'rent', compound: 'Mivida' }, photos: [], describe: 'x' });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('ubox-place')).toBeTruthy());
  expect(screen.getByText(/Mivida/)).toBeTruthy();
  expect(screen.getByTestId('unit-notice')).toBeTruthy();
});

test('a sale shows all form sections on one page without section shortcuts', async () => {
  await wrap();
  expect(screen.queryByTestId('step-next')).toBeNull();
  expect(screen.getByTestId('f-price_value')).toBeTruthy(); // size and price
  expect(screen.getByTestId('f-is_ready')).toBeTruthy(); // a sale has delivery and payment choices
  expect(screen.getByTestId('f-pay_mode')).toBeTruthy();
  expect(screen.queryByTestId('f-delivery_year')).toBeNull(); // delivery year expands on "Later delivery"
  fireEvent.press(screen.getByRole('button', { name: 'تسليم لاحق' }));
  await waitFor(() => expect(screen.getByTestId('f-delivery_year')).toBeTruthy());
  expect(screen.queryByTestId('jump-3')).toBeNull();
  expect(screen.getByTestId('f-owner_phone')).toBeTruthy(); // owner
});

test.each(['light', 'dark'] as const)('currency chips switch from muted to green without layout animation in %s mode', async (appearance) => {
  usePrefs.setState({ appearance });
  await wrap();
  // The chip shows the currency name in Arabic (the value stays USD).
  const usd = () => screen.getByRole('button', { name: 'دولار' });
  expect(StyleSheet.flatten(usd().props.style)).toMatchObject({ backgroundColor: emeraldSurfaces[appearance].cardSubtle, borderColor: COLORS[appearance]['line-strong'] });
  expect(StyleSheet.flatten(screen.getByText('دولار').props.style).color).toBe(COLORS[appearance].muted);
  expect(usd().props.onLayout).toBeUndefined();
  await fireEvent.press(usd());
  expect(StyleSheet.flatten(usd().props.style)).toMatchObject(themeFor(appearance).fills.action);
  expect(usd().props.accessibilityState.selected).toBe(true);
});

test('a rental omits delivery and payment but retains the owner section', async () => {
  await draft.saveDraft({ fields: { listing_type: 'rent' }, photos: [], describe: '' });
  await wrap();
  await waitFor(() => expect(screen.queryByTestId('f-delivery_year')).toBeNull());
  expect(screen.getByTestId('f-owner_phone')).toBeTruthy();
});

test('the code comes right after the place picker, before sale or rent', async () => {
  await wrap();
  const tree = JSON.stringify(screen.toJSON());
  const at = (id: string) => tree.indexOf(id);
  expect(at('unit-box-input')).toBeGreaterThan(-1);
  expect(screen.queryByTestId('jump-1')).toBeNull();
  expect(at('unit-box-input')).toBeLessThan(at('f-code'));
  expect(at('f-code')).toBeLessThan(at('f-listing_type'));
});

test('the client description is written from the unit fields while nobody has typed in it', async () => {
  await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida', property_type: 'apartment', bedrooms: '3', area_value: '150' }, photos: [], describe: '' });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('clean-summary').props.value).toMatch(/3 (bedrooms|غرف)/));
});

test('without a place, the form explains the requirement and Save refuses', async () => {
  m.reviewUnit.mockResolvedValue({ ok: true, blockers: [], warnings: [], duplicate: null });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('blockers')).toBeTruthy());
  await waitFor(() => expect(screen.getByTestId('save-unit')).toBeEnabled());
  await fireEvent.press(screen.getByTestId('save-unit'));
  expect(screen.getByTestId('save-summary')).toBeTruthy();
  expect(screen.getByText(/Pick a place from the list|اختار مكان من القايمة/)).toBeTruthy();
  expect(m.createUnit).not.toHaveBeenCalled();
});

test('a place picked in the box lets the save through', async () => {
  m.reviewUnit.mockResolvedValue({ ok: true, blockers: [], warnings: [], duplicate: null });
  m.createUnit.mockResolvedValue({ code: 'NH-V14', photos: 0, photosFailed: 0 });
  await draft.saveDraft({ fields: { listing_type: 'sale', area_id: 'a1', place_label: 'New Cairo' }, photos: [], describe: '' });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('save-unit')).toBeEnabled());
  await fireEvent.press(screen.getByTestId('save-unit'));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('Unit', { code: 'NH-V14' }));
});

test('the agency\'s first unit opens with the client link ready, only once', async () => {
  const save = async (code: string) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(['me'], { broker: { id: 'b-first' }, onboarding: { hasUnit: false } });
    m.createUnit.mockResolvedValueOnce({ code, photos: 0, photosFailed: 0 });
    await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida' }, photos: [], describe: '' });
    const r = await render(<QueryClientProvider client={qc}><AddUnitScreen /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId('save-unit')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('save-unit'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    await r.unmount();
  };
  await save('NH-F1');
  expect(mockReplace).toHaveBeenLastCalledWith('Unit', { code: 'NH-F1', firstLink: true });
  mockReplace.mockClear();
  await save('NH-F2');
  expect(mockReplace).toHaveBeenLastCalledWith('Unit', { code: 'NH-F2' });
});

test('a delayed paste adds its features without replacing a place chosen while it loads', async () => {
  let resolve!: (response: unknown) => void;
  (api.placeBoxResolve as jest.Mock).mockReturnValueOnce(new Promise((done) => { resolve = done; }));
  m.placeBox.mockResolvedValue({ items: [{ kind: 'compound', id: 'chosen', name_en: 'Mivida', name_ar: 'Mivida', path: 'Cairo' }] });
  await wrap();
  await fireEvent.changeText(screen.getByTestId('describe'), 'An apartment for sale in Hyde Park with a roof and lots of space');
  await fireEvent.changeText(screen.getByTestId('unit-box-input'), 'Mivida');
  await fireEvent.press(await screen.findByTestId('ubox-opt-chosen'));
  await act(async () => { resolve({ place: { kind: 'compound', id: 'pasted', name_en: 'Hyde Park', name_ar: 'Hyde Park', path: 'Cairo' }, features: [{ key: 'roof', label: 'Roof' }] }); });
  expect(screen.getByTestId('ubox-place').props.accessibilityLabel).toContain('Mivida');
  expect(screen.getByTestId('ubox-feature-roof')).toBeTruthy();
});

test('discarding a draft resets duplicate confirmation so a subsequent unit must confirm again', async () => {
  m.reviewUnit.mockResolvedValue({ ok: true, blockers: [], warnings: [], duplicate: 'NH-V12' });
  await draft.saveDraft({ fields: { listing_type: 'sale', compound: 'Mivida' }, photos: [], describe: '' });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('dup-ack')).toBeTruthy());
  await fireEvent(screen.getByTestId('dup-ack'), 'valueChange', true);
  expect(screen.getByTestId('dup-ack').props.value).toBe(true);

  await fireEvent.press(screen.getByText(/Discard draft|امسح المسودة/));
  await waitFor(() => expect(screen.getByTestId('dup-ack').props.value).toBe(false));
});
