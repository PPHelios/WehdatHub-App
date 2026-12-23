import React from 'react';
import { StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { featureChip } from '../src/featureLabels';
import { withBrandFont } from '../src/fonts';
import { stageLabel } from '../src/i18n';
import { Icon } from '../src/components/Icon';
import { BAR_WIDTH, Logo } from '../src/components/Logo';
import { COLORS, PALETTE } from '@wehdathub/shared';
import { usePrefs } from '../src/prefs';
import { useAuth } from '../src/auth';
import { labelOf, FURNISHING } from '../src/unitOptions';

test('text weights select their Readex Pro face, and an own font is kept', () => {
  expect(StyleSheet.flatten(withBrandFont({ fontWeight: '700' }))).toMatchObject({ fontFamily: 'ReadexPro-Bold' });
  expect(StyleSheet.flatten(withBrandFont({ fontWeight: '600' }))).toMatchObject({ fontFamily: 'ReadexPro-SemiBold' });
  expect(StyleSheet.flatten(withBrandFont({ fontWeight: '500' }))).toMatchObject({ fontFamily: 'ReadexPro-Medium' });
  expect(StyleSheet.flatten(withBrandFont({ fontSize: 14 }))).toMatchObject({ fontFamily: 'ReadexPro-Regular' });
  expect(StyleSheet.flatten(withBrandFont({ fontFamily: 'Menlo' }))?.fontFamily).toBe('Menlo');
});

test('lead stages carry an icon and the website wording', () => {
  expect(stageLabel('ar', 'contacted')).toBe('📞 اتكلمنا');
  expect(stageLabel('en', 'won')).toBe('✅ Won');
});

test('features are readable chips, not codes', () => {
  expect(featureChip('nanny_room', 'ar')).toMatchObject({ label: 'غرفة مربية', icon: '🛏' });
  expect(featureChip('furnished', 'en').label).toBe('Furnished');
  expect(featureChip('some_new_thing', 'en').label).toBe('some new thing');
  expect(labelOf(FURNISHING, 'furnished', 'ar')).toBe('مفروشة');
});

test('the icons and the logo draw', async () => {
  await render(<><Icon name="search" color="#000" /><Logo /></>);
  expect(screen.getByTestId('icon-search')).toBeTruthy();
  expect(screen.getByTestId('logo-mark')).toBeTruthy();
});

afterEach(() => useAuth.setState({ broker: null }));

test('the splash logo names the app in English and in Arabic, whatever the app language', async () => {
  useAuth.setState({ broker: { lang: 'en' } as never });
  await render(<Logo bilingual />);
  expect(screen.getByText('هب')).toBeTruthy();
  expect(screen.getByText(/Wehdat/)).toBeTruthy();
});

test('the header logo names the app in the app language, in a width a long title cannot run into', async () => {
  useAuth.setState({ broker: { lang: 'ar' } as never });
  await render(<Logo bar />);
  expect(screen.getByText('هب')).toBeTruthy();
  expect(screen.queryByText(/Wehdat/)).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('logo').props.style).maxWidth).toBe(BAR_WIDTH);
  expect(BAR_WIDTH + 16).toBeLessThanOrEqual(80); // with its padding, inside what a header leaves beside a centred title
});

test('the header logo reads in English when the app is in English', async () => {
  useAuth.setState({ broker: { lang: 'en' } as never });
  await render(<Logo bar />);
  expect(screen.getByText(/Wehdat/)).toBeTruthy();
  expect(screen.queryByText('هب')).toBeNull();
});


test.each(['light', 'dark'] as const)('shows a readable logo in %s mode', async appearance => {
  const previous = usePrefs.getState().appearance;
  usePrefs.setState({ appearance });
  try {
    await render(<Logo lang="en" bar />);
    expect(StyleSheet.flatten(screen.getByText('Wehdat').props.style).color).toBe(COLORS[appearance].ink);
    expect(StyleSheet.flatten(screen.getByText('Hub').props.style).color).toBe(appearance === 'dark' ? COLORS.dark['brand-ink'] : PALETTE.light['action-1']);
    expect(StyleSheet.flatten(screen.getByText('Wehdat').props.style).textShadowColor).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByText('Hub').props.style).textShadowColor).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('logo').props.style).backgroundColor).toBeUndefined();
  } finally {
    await act(async () => { usePrefs.setState({ appearance: previous }); });
  }
});
