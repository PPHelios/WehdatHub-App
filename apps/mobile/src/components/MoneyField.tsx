import React from 'react';
import type { Lang } from '@wehdathub/shared';
import { Field } from './Field';
import { plain, readPrice, withCommas } from '../readback';

type Props = Omit<React.ComponentProps<typeof Field>, 'keyboardType' | 'value' | 'onChangeText'> & {
  value: string;
  onChangeText: (plainDigits: string) => void;
  /** When set, shows the live word readback underneath (e.g. "8 ألف", "10 million"). */
  lang?: Lang;
};

/** The one money box: digits-only keypad, thousands commas on display, plain digits stored. */
export function MoneyField({ value, onChangeText, lang, hint, ...props }: Props) {
  return (
    <Field
      {...props}
      value={withCommas(value)}
      onChangeText={(v) => onChangeText(plain(v))}
      hint={hint ?? (lang ? readPrice(value, lang) : undefined)}
      keyboardType="number-pad"
      autoCorrect={false}
    />
  );
}
