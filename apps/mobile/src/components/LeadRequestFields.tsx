import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ApiLead, Lang, LeadRequestCriteria } from '@wehdathub/shared';
import { api } from '../api';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { t } from '../i18n';
import { options, PROPERTY_TYPES } from '../unitOptions';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chip } from './Chip';
import { Chips } from './Chips';
import { Field } from './Field';
import { PressableScale } from './PressableScale';

export function LeadRequestFields({ lang, tenant, value, onChange, expanded = false }: {
  lang: Lang;
  tenant: boolean;
  expanded?: boolean;
  value: LeadRequestCriteria;
  onChange: (criteria: LeadRequestCriteria) => void;
}) {
  const { colors, elev } = useTheme();
  const hasCriteria = Boolean(value.place || value.type || value.types?.length || value.budget || value.bedrooms_min || value.bedrooms_max);
  const [open, setOpen] = useState(hasCriteria);
  const [preview, setPreview] = useState<{ total: number; summary: string; alertsEligible: boolean; usingDefaultFx: string[] } | null>(null);
  const [placeSuggestions, setPlaceSuggestions] = useState<{ id: string; label: string; path: string }[]>([]);
  const seqRef = useRef(0);
  const placeSeqRef = useRef(0);
  // The label just chosen from the list: asking for it again would only bring the list back.
  const pickedRef = useRef<string | null>(null);
  useEffect(() => { if (hasCriteria) setOpen(true); }, [hasCriteria]);

  useEffect(() => {
    const q = (value.place ?? '').trim();
    const seq = ++placeSeqRef.current; // before the returns, so a late answer is ignored
    if (q.length < 2 || q === pickedRef.current) { setPlaceSuggestions([]); return; }
    const timer = setTimeout(() => {
      api.placeSuggest(q)
        .then((res) => {
          if (placeSeqRef.current !== seq) return;
          const items = (res.items || []).slice(0, 6).map((it) => ({
            id: `${it.kind}:${it.id}`,
            label: (lang === 'ar' ? it.name_ar || it.name_en : it.name_en || it.name_ar) || '',
            path: it.path || '',
          })).filter((x) => x.label);
          setPlaceSuggestions(items);
        })
        .catch(() => { if (placeSeqRef.current === seq) setPlaceSuggestions([]); });
    }, 300);
    return () => clearTimeout(timer);
  }, [value.place, lang]);

  const selectedTypes = value.types?.length ? value.types : (value.type ? [value.type] : []);
  const toggleType = (key: string) => {
    if (!key) return onChange({ ...value, type: '', types: undefined });
    const next = selectedTypes.includes(key) ? selectedTypes.filter((x) => x !== key) : [...selectedTypes, key];
    onChange({ ...value, type: next[0] || '', types: next.length > 1 ? next : undefined });
  };
  const GROUPS: { key: string; ar: string; en: string; items: string[] }[] = [
    { key: 'res', ar: 'شقق ودوبلكس', en: 'Apartments & duplex', items: ['apartment', 'duplex'] },
    { key: 'vil', ar: 'فيلات', en: 'Villas', items: ['villa', 'twin_villa', 'townhouse'] },
    { key: 'com', ar: 'تجاري وإداري', en: 'Commercial', items: ['office', 'clinic', 'shop'] },
  ];
  const applyGroup = (items: string[]) => {
    const valid = items.filter((k) => PROPERTY_TYPES.some((o) => o.value === k));
    if (!valid.length) return;
    onChange({ ...value, type: valid[0], types: valid.length > 1 ? valid : undefined });
  };

  // By content, not identity: a parent that rebuilds the object must not restart the preview.
  const criteria = JSON.stringify(value);
  useEffect(() => {
    const seq = ++seqRef.current;
    if (!hasCriteria) { setPreview(null); return; }
    const timer = setTimeout(() => {
      const kind: ApiLead['kind'] = tenant ? 'tenant' : 'buyer';
      api.previewLeadRequest({ kind, requestCriteria: JSON.parse(criteria) as LeadRequestCriteria })
        .then((res) => {
          if (seqRef.current !== seq) return;
          setPreview(res.empty ? null : { total: res.total, summary: res.summary, alertsEligible: res.alertsEligible, usingDefaultFx: res.usingDefaultFx });
        })
        .catch(() => { if (seqRef.current === seq) setPreview(null); });
    }, 450);
    return () => clearTimeout(timer);
  }, [hasCriteria, tenant, criteria]);

  const currency = value.currency ?? 'EGP';
  const showDefaultFx = preview && currency !== 'EGP' && preview.usingDefaultFx.includes(currency);
  const fields = (
    <View style={{ gap: spacing.sm }}>
      <Field label={t(lang, 'requestPlace')} value={value.place ?? ''}
        onChangeText={(place) => { pickedRef.current = null; onChange({ ...value, place }); }} maxLength={120} />
      {placeSuggestions.length > 0 ? (
        <View testID="request-place-list" style={[styles.list, elev('md'), { borderColor: colors.border, backgroundColor: colors.card }]}>
          {placeSuggestions.map((s) => (
            <PressableScale soft key={s.id} accessibilityRole="button" style={styles.opt}
              onPress={() => { pickedRef.current = s.label.trim(); setPlaceSuggestions([]); onChange({ ...value, place: s.label }); }}>
              <Text variant="body" weight="bold" style={{ color: colors.text }}>{s.label}</Text>
              {s.path ? <Text variant="bodySm" style={{ color: colors.muted }}>{s.path}</Text> : null}
            </PressableScale>
          ))}
        </View>
      ) : null}
      <Text>{t(lang, 'requestUnitType')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {GROUPS.map((g) => {
          const active = g.items.length > 0 && g.items.every((k) => selectedTypes.includes(k)) && selectedTypes.length === g.items.length;
          return (
            <Chip key={g.key} label={lang === 'ar' ? g.ar : g.en} selected={active} onPress={() => applyGroup(g.items)} />
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {[{ value: '', label: t(lang, 'requestAnyType') }, ...options(PROPERTY_TYPES, lang)].map((opt) => {
          const active = opt.value === '' ? selectedTypes.length === 0 : selectedTypes.includes(opt.value);
          return (
            <Chip key={opt.value || '__any'} label={opt.label} selected={active} onPress={() => toggleType(opt.value)} />
          );
        })}
      </View>
      <Field testID="request-rooms-from" label={t(lang, 'requestRoomsFrom')} value={value.bedrooms_min ?? ''}
        onChangeText={(bedrooms_min) => onChange({ ...value, bedrooms_min })} keyboardType="number-pad" maxLength={2} />
      <Field testID="request-rooms-to" label={t(lang, 'requestRoomsTo')} value={value.bedrooms_max ?? ''}
        onChangeText={(bedrooms_max) => onChange({ ...value, bedrooms_max })} keyboardType="number-pad" maxLength={2} />
      <Field label={t(lang, tenant ? 'requestMaxRent' : 'requestMaxPurchase')}
        value={value.budget ?? ''} onChangeText={(budget) => onChange({ ...value, budget })} keyboardType="number-pad" maxLength={12} />
      <Text>{t(lang, 'requestCurrency')}</Text>
      <Chips value={currency}
        options={['EGP', 'USD', 'EUR'].map((c) => ({ value: c, label: c }))}
        onChange={(c) => onChange({ ...value, currency: c })} />
      {preview ? (
        <View style={{ gap: 2 }}>
          <Text style={{ color: colors.text, fontSize: typeScale.bodySm.fontSize }}>
            {`${preview.summary} · ${preview.total} ${t(lang, 'matchesN')}${showDefaultFx ? ` · ${t(lang, 'requestDefaultFx')}` : ''}`}
          </Text>
          <Text style={{ color: preview.alertsEligible ? colors.primaryInk : colors.muted, fontSize: typeScale.caption.fontSize }}>
            {t(lang, preview.alertsEligible ? 'requestAlertsWillTurnOn' : 'requestAlertsBlockedShort')}
          </Text>
        </View>
      ) : null}
      <Text style={{ color: colors.muted, fontSize: typeScale.caption.fontSize }}>{t(lang, 'requestAlertRule')}</Text>
    </View>
  );
  return (
    <View style={{ gap: spacing.sm }}>
      {expanded
        ? <Text style={{ color: colors.text, fontWeight: '600' }}>{t(lang, 'leadRequestOptional')}</Text>
        : <Button variant="secondary" size="sm" onPress={() => setOpen(!open)} label={t(lang, 'leadRequestOptional')} />}
      {expanded || open ? fields : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: radius.card, overflow: 'hidden' },
  opt: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
