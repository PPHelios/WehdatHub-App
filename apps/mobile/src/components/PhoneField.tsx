import React, { useState } from 'react';
import { contactPhoneSchema, displayPhone } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { Field } from './Field';
import { phoneHelp } from '../readback';

type FieldProps = React.ComponentProps<typeof Field>;

/** Whether a typed phone is one the server takes (mobile, or + and a country code). Empty counts as fine here. */
export const phoneOk = (v: string | undefined) => !String(v ?? '').trim() || contactPhoneSchema.safeParse(String(v).trim()).success;

/**
 * The one phone box: number pad, left-to-right digits, the phone's own autofill. The "mobile only" note shows under
 * the box only once a typed number is wrong (after leaving the box), or when the screen says it is wrong.
 */
export function PhoneField({ lang, hint, invalid, onBlur, ...props }: Omit<FieldProps, 'keyboardType'> & { lang: Lang }) {
  const [left, setLeft] = useState(false);
  const raw = String(props.value ?? '').trim();
  const bad = Boolean(invalid) || (left && !phoneOk(raw));
  const valid = Boolean(raw) && !bad && phoneOk(raw);
  return (
    <Field
      {...props}
      keyboardType="phone-pad"
      textContentType="telephoneNumber"
      autoComplete="tel"
      autoCorrect={false}
      invalid={bad}
      hint={bad ? phoneHelp(lang) : valid ? `✅ ${displayPhone(raw)}` : hint}
      onBlur={(e) => { setLeft(true); onBlur?.(e); }}
    />
  );
}
