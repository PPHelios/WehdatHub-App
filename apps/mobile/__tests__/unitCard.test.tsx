import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { COLORS } from '@wehdathub/shared';
import type { ApiUnitListItem } from '@wehdathub/shared';
import { UnitCard, UNIT_PHOTO_WIDTH } from '../src/components/UnitCard';
import { Pill } from '../src/components/Pill';
import { usePrefs } from '../src/prefs';
import { GREEN_PALETTE, radius } from '../src/theme';

const unit = (over: Partial<ApiUnitListItem> = {}): ApiUnitListItem =>
  ({ id: 'u1', code: 'HP-301', status: 'active', title: null, propertyType: 'apartment', dealType: 'sale', price: 9_500_000, priceText: null, area: 180, bedrooms: 3, bathrooms: 2, compound: 'Hyde Park', district: 'New Cairo', city: 'Cairo', finishing: 'Fully finished', photo: null, ...over }) as ApiUnitListItem;

afterEach(() => usePrefs.setState({ appearance: 'system' }));

test('a unit card uses app card tokens, place, facts and deal pill', async () => {
  await render(<UnitCard unit={unit()} lang="en" onPress={() => undefined} />);
  expect(screen.getByTestId('place-HP-301').props.children).toBe('New Cairo · Cairo');
  expect(screen.getByLabelText('3 beds')).toHaveTextContent('3');
  expect(screen.getByLabelText('2 baths')).toHaveTextContent('2');
  expect(screen.getByLabelText('180 m²')).toHaveTextContent('180 m²');
  expect(screen.getByTestId('code-HP-301')).toHaveTextContent('HP-301');
  expect(screen.getByTestId('deal-HP-301')).toBeTruthy();
  const cardStyle = StyleSheet.flatten(screen.getByTestId('unit-card-HP-301').props.style);
  expect(cardStyle.borderRadius).toBe(radius.card);
});

test('a unit card uses unified Pill styling across Arabic and dark mode with accessible price ink', async () => {
  usePrefs.setState({ appearance: 'dark' });
  await render(<UnitCard unit={unit({ propertyType: 'villa', dealType: 'rent', mine: true })} lang="ar" onPress={() => undefined} />);
  expect(screen.getByTestId('deal-HP-301')).toHaveTextContent('إيجار');
  expect(screen.getByTestId('owner-HP-301')).toHaveTextContent('وحدتك');
  expect(screen.getByTestId('code-HP-301')).toHaveTextContent('HP-301');
  expect(screen.queryByTestId('badges-HP-301')).toBeNull();
  const priceStyle = StyleSheet.flatten(screen.getByTestId('price-HP-301').props.style);
  expect(priceStyle.color).toBe(GREEN_PALETTE.primaryInkDark);
});

test('the your-unit chip shows only on the viewer own unit', async () => {
  const { rerender } = await render(<UnitCard unit={unit({ mine: true })} lang="en" onPress={() => undefined} />);
  expect(screen.getByTestId('owner-HP-301')).toHaveTextContent('Your unit');
  await rerender(<UnitCard unit={unit({ mine: false })} lang="en" onPress={() => undefined} />);
  expect(screen.queryByTestId('owner-HP-301')).toBeNull();
  expect(screen.getByTestId('code-HP-301')).toBeTruthy();
});

test('feature chips show the features that fit in two rows and a +N chip for the rest', async () => {
  const features = ['balcony', 'parking', 'elevator', 'terrace', 'view_garden'];
  // No type/finishing here: those lead the chips and are covered below.
  await render(<UnitCard unit={{ ...unit({ propertyType: null, finishing: null }), features } as ApiUnitListItem} lang="en" onPress={() => undefined} />);
  // Every chip measures 100px and the feature row is 210px: two per row. The "+N" chip needs a slot too, so 3 features show and "+2" closes the row.
  for (const label of ['Balcony', 'Parking', 'Elevator', 'Terrace', 'Garden view', '+5']) {
    // The measuring row is hidden from assistive tech, hence includeHiddenElements.
    await fireEvent(screen.getByTestId(`feat-measure-${label}`, { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { width: 100 } } });
  }
  await fireEvent(screen.getByTestId('feats-HP-301'), 'layout', { nativeEvent: { layout: { width: 210 } } });
  expect(screen.getByText('+2')).toBeTruthy();
  expect(screen.getByText('Elevator')).toBeTruthy();
  expect(screen.queryByText('Terrace')).toBeNull();
  expect(screen.queryByText('Garden view')).toBeNull();
});

test('type pill sits beside the sale pill on the photo', async () => {
  await render(<UnitCard unit={unit({ propertyType: 'apartment', finishing: null })} lang="en" onPress={() => undefined} />);
  expect(screen.getByTestId('deal-HP-301')).toBeTruthy();
  expect(screen.getByTestId('type-HP-301')).toBeTruthy();
});

test('with no photo the card keeps a full-height branded photo area with a note', async () => {
  await render(<UnitCard unit={unit({ photo: null })} lang="en" onPress={() => undefined} />);
  const box = screen.getByTestId('no-photo-HP-301');
  expect(StyleSheet.flatten(box.props.style).width).toBe(UNIT_PHOTO_WIDTH);
  expect(screen.getByText('No photo yet')).toBeTruthy();
});

test('price shows the currency as its own label, Sale and Mine pills both show, title allows 2 lines', async () => {
  await render(<UnitCard unit={unit({ mine: true, currency: 'USD', compound: 'Hyde Park Residences Phase One' })} lang="en" onPress={() => undefined} />);
  expect(screen.getByText('USD')).toBeTruthy();
  expect(screen.getByTestId('deal-HP-301')).toBeTruthy();
  expect(screen.getByTestId('owner-HP-301')).toBeTruthy();
  expect(screen.getByTestId('title-HP-301').props.numberOfLines).toBe(2);
});

test('last update label and reason chips (max 2) show; no timestamp shows nothing', async () => {
  const updatedAt = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const { rerender } = await render(<UnitCard unit={unit({ updatedAt })} reasons={['✓ A', '✓ B', '✓ C']} lang="en" onPress={() => undefined} />);
  expect(screen.getByText('2d ago')).toBeTruthy();
  expect(screen.getByText('✓ B')).toBeTruthy();
  expect(screen.queryByText('✓ C')).toBeNull();
  await rerender(<UnitCard unit={unit({ updatedAt: null })} lang="en" onPress={() => undefined} />);
  expect(screen.queryByTestId('updated-HP-301')).toBeNull();
});

test('a card with no place leaves the place line out', async () => {
  await render(<UnitCard unit={unit({ district: null, city: null })} lang="en" onPress={() => undefined} />);
  expect(screen.queryByTestId('place-HP-301')).toBeNull();
});

test('a solid green pill uses white text in dark mode', async () => {
  usePrefs.setState({ appearance: 'dark' });
  await render(<Pill solid tone="primary" label="Sale" />);
  const text = StyleSheet.flatten(screen.getByText('Sale').props.style);
  expect(text.color).toBe('#FFFFFF');
});

test('a solid accent pill uses the accent text colour in both modes', async () => {
  usePrefs.setState({ appearance: 'light' });
  const { rerender, unmount } = await render(<Pill solid tone="accent" label="Rent" />);
  expect(StyleSheet.flatten(screen.getByText('Rent').props.style).color).toBe(COLORS.light['on-accent']);
  usePrefs.setState({ appearance: 'dark' });
  await rerender(<Pill solid tone="accent" label="Rent" />);
  expect(StyleSheet.flatten(screen.getByText('Rent').props.style).color).toBe(COLORS.dark['on-accent']);
  await unmount();
});

test('a unit card renders USD and EUR currencies in Arabic and English instead of forcing EGP', async () => {
  const { rerender } = await render(<UnitCard unit={unit({ price: 320_000, currency: 'USD' })} lang="en" onPress={() => undefined} />);
  expect(screen.getByTestId('price-HP-301')).toHaveTextContent('320,000 USD');
  await rerender(<UnitCard unit={unit({ price: 320_000, currency: 'USD', dealType: 'rent', rentPeriod: 'monthly' })} lang="ar" onPress={() => undefined} />);
  expect(screen.getByTestId('price-HP-301')).toHaveTextContent('320,000 دولار شهرياً');
  await rerender(<UnitCard unit={unit({ price: 450_000, currency: 'EUR' })} lang="ar" onPress={() => undefined} />);
  expect(screen.getByTestId('price-HP-301')).toHaveTextContent('450,000 يورو');
});
