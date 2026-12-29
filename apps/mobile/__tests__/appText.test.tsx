import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { AppText, AppTextInput } from '../src/components/AppText';

const { readFileSync } = require('fs');
const { join, resolve } = require('path');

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

test('AppTextInput adds vertical padding floor only when caller omits it', async () => {
  await render(<><AppTextInput testID="a" /><AppTextInput testID="b" style={{ paddingVertical: 0 }} /></>);
  expect(StyleSheet.flatten(screen.getByTestId('a').props.style).paddingVertical).toBe(6);
  expect(StyleSheet.flatten(screen.getByTestId('b').props.style).paddingVertical).toBe(0);
});

test('bundled Readex Pro fonts declare deep enough descenders for Arabic (ج ح خ ع غ ي)', () => {
  const dirs = [
    resolve(__dirname, '../android/app/src/main/assets/fonts'),
    resolve(__dirname, '../ios/WehdatHub/Fonts'),
  ];
  const weights = ['ReadexPro-Regular.ttf', 'ReadexPro-Medium.ttf', 'ReadexPro-SemiBold.ttf', 'ReadexPro-Bold.ttf'];
  for (const dir of dirs) {
    for (const file of weights) {
      const buf = readFileSync(join(dir, file));
      const numTables = buf.readUInt16BE(4);
      const tables: Record<string, number> = {};
      for (let i = 0; i < numTables; i++) {
        const rec = 12 + i * 16;
        tables[buf.toString('ascii', rec, rec + 4)] = buf.readUInt32BE(rec + 8);
      }
      expect(buf.readInt16BE(tables.hhea + 6)).toBeLessThanOrEqual(-500);
      expect(buf.readInt16BE(tables['OS/2'] + 70)).toBeLessThanOrEqual(-500);
    }
  }
});
