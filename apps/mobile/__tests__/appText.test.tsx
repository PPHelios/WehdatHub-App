import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { AppText } from '../src/components/AppText';

test('AppText uses Readex Pro and caps the text size at 1.5x', async () => {
  await render(<AppText testID="t" style={{ fontWeight: '700' }}>hi</AppText>);
  const el = screen.getByTestId('t');
  expect(el.props.maxFontSizeMultiplier).toBe(1.5);
  expect(JSON.stringify(el.props.style)).toContain('ReadexPro-Bold');
});

test('on iPhone every text has room for the dots under a final ي', async () => {
  await render(<><AppText testID="plain">شهري</AppText><AppText testID="small" style={{ fontSize: 13 }}>شهري</AppText><AppText testID="own" style={{ fontSize: 13, lineHeight: 30 }}>شهري</AppText></>);
  const height = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).lineHeight;
  expect([height('plain'), height('small'), height('own')]).toEqual([21, 20, 30]);
});
