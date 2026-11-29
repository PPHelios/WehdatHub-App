import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Lang, LeadRequestCriteria } from '@wehdathub/shared';
import { spacing } from '../theme';
import { t } from '../i18n';
import { options, PROPERTY_TYPES } from '../unitOptions';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { Field } from './Field';

export function LeadRequestFields({ lang, tenant, value, onChange, expanded = false }: {
  lang: Lang;
  tenant: boolean;
  expanded?: boolean;
  value: LeadRequestCriteria;
  onChange: (criteria: LeadRequestCriteria) => void;
}) {
  const hasCriteria = Boolean(value.place || value.type || value.budget);
  const [open, setOpen] = useState(hasCriteria);
  useEffect(() => { if (hasCriteria) setOpen(true); }, [hasCriteria]);
  return (
    <View style={{ gap: spacing.sm }}>
      {!expanded && <Button variant="secondary" size="sm" onPress={() => setOpen(!open)}
        label={t(lang, 'leadRequestOptional')} />}
      {(open || expanded) && <>
        <Field label={t(lang, 'requestPlace')} value={value.place ?? ''}
          onChangeText={(place) => onChange({ ...value, place })} maxLength={120} />
        <Text>{t(lang, 'requestUnitType')}</Text>
        <Chips value={value.type ?? ''}
          options={[{ value: '', label: t(lang, 'requestAnyType') }, ...options(PROPERTY_TYPES, lang)]}
          onChange={(type) => onChange({ ...value, type })} />
        <Field label={t(lang, tenant ? 'requestMaxRent' : 'requestMaxPurchase')}
          value={value.budget ?? ''} onChangeText={(budget) => onChange({ ...value, budget })} keyboardType="number-pad" maxLength={12} />
        <Text>{t(lang, 'requestCurrency')}</Text>
        <Chips value={value.currency ?? 'EGP'}
          options={['EGP', 'USD', 'EUR'].map((currency) => ({ value: currency, label: currency }))}
          onChange={(currency) => onChange({ ...value, currency })} />
      </>}
    </View>
  );
}
