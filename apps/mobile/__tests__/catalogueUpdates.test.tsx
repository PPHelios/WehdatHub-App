import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CatalogueUpdatesScreen, PriceSheetScreen } from '../src/screens/CatalogueUpdatesScreen';
import { api } from '../src/api';

const mockBack = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: mockBack }), useRoute: () => ({ params: { projectId: 'p1', sheetId: 's1' } }) }));
jest.mock('../src/api', () => ({ api: { catalogueUpdates: jest.fn(), readCatalogueUpdate: jest.fn(), applyCatalogueUpdate: jest.fn(), discardCatalogueUpdate: jest.fn(), undoCatalogueUpdate: jest.fn(), priceSheet: jest.fn(), applyPriceSheet: jest.fn(), discardPriceSheet: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const update = (o = {}) => ({ id: 'u1', status: 'preview', action: 'status', input: 'B12-304 sold', title: 'Mark sold: B12-304', lines: ['1 units'], units: 1, canUndo: false, createdAt: '2026-12-01T10:00:00Z', appliedAt: null, createdByName: null, ...o });

test('a typed update becomes a card, applies, and can then be undone', async () => {
  m.catalogueUpdates.mockResolvedValue({ items: [] });
  m.readCatalogueUpdate.mockResolvedValue({ update: update() });
  m.applyCatalogueUpdate.mockResolvedValue({ update: update({ status: 'applied', canUndo: true }), changed: 1 });
  m.undoCatalogueUpdate.mockResolvedValue({ ok: true, restored: 1, skipped: 0 });
  await wrap(<CatalogueUpdatesScreen />);
  await fireEvent.changeText(screen.getByTestId('cu-text'), 'B12-304 sold');
  await fireEvent.press(screen.getByTestId('cu-read'));
  await waitFor(() => expect(screen.getByText('Mark sold: B12-304')).toBeTruthy());
  expect(m.readCatalogueUpdate).toHaveBeenCalledWith('B12-304 sold');
  await fireEvent.press(screen.getByTestId('cu-apply'));
  await waitFor(() => expect(m.applyCatalogueUpdate).toHaveBeenCalledWith('u1'));
  await waitFor(() => expect(screen.getByTestId('cu-undo')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('cu-undo'));
  await waitFor(() => expect(m.undoCatalogueUpdate).toHaveBeenCalledWith('u1'));
});

test('a price sheet sends the units marked sold when applied', async () => {
  m.priceSheet.mockResolvedValue({ sheet: { id: 's1', fileName: 'badya.csv', status: 'preview', source: 'file', createdAt: '2026-12-01T10:00:00Z', summary: { new: 1, changed: 1, removed: 1 }, entries: [
    { action: 'changed', row: 2, code: 'BD-1', devCode: 'B12-304', type: 'apartment', bedrooms: 3, area: 165, areaTo: null, price: 9500000, priceFrom: false, perM2: null, oldPrice: 9200000, sold: false, oldStatus: null, listingId: 'l1', error: null },
    { action: 'removed', row: null, code: 'BD-7', devCode: 'B12-700', type: 'apartment', bedrooms: 2, area: 120, areaTo: null, price: null, priceFrom: false, perM2: null, oldPrice: 7000000, sold: false, oldStatus: null, listingId: 'l7', error: null },
  ] } });
  m.applyPriceSheet.mockResolvedValue({ ok: true, created: 0, updated: 1, sold: 1 });
  await wrap(<PriceSheetScreen />);
  await waitFor(() => expect(screen.getByTestId('ps-changed-BD-1')).toBeTruthy());
  expect(screen.getByTestId('ps-changed-BD-1').props.children.join('')).toContain('9,200,000 → 9,500,000');
  await fireEvent.press(screen.getByTestId('ps-sold-BD-7'));
  await fireEvent.press(screen.getByTestId('ps-apply'));
  await waitFor(() => expect(m.applyPriceSheet).toHaveBeenCalledWith('p1', 's1', ['l7']));
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
});

test('a price sheet explains a bad row in words and says a sold unit goes back to available', async () => {
  m.priceSheet.mockResolvedValue({ sheet: { id: 's2', fileName: 'x.csv', status: 'preview', source: 'file', createdAt: '2026-12-01T10:00:00Z', summary: { changed: 1, invalid: 1 }, entries: [
    { action: 'changed', row: 2, code: 'BD-1', devCode: 'B12-304', type: 'apartment', bedrooms: 3, area: 165, areaTo: null, price: 9500000, priceFrom: false, perM2: null, oldPrice: 9200000, sold: false, oldStatus: 'sold', listingId: 'l1', error: null },
    { action: 'invalid', row: 5, code: null, devCode: null, type: null, bedrooms: null, area: null, areaTo: null, price: null, priceFrom: false, perM2: null, oldPrice: null, sold: false, oldStatus: null, listingId: null, error: 'price' },
  ] } });
  await wrap(<PriceSheetScreen />);
  await waitFor(() => expect(screen.getByTestId('ps-changed-BD-1')).toBeTruthy());
  expect(screen.getByTestId('ps-changed-BD-1').props.children.join('')).toContain('هترجع متاحة');
  expect(screen.getByText(/سعر ناقص أو مش مفهوم/)).toBeTruthy();
  expect(screen.queryByText(/: price$/)).toBeNull();
});
