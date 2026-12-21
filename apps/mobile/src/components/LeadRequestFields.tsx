import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { ApiLead, Lang, LeadRequestCriteria } from '@wehdathub/shared';
import { api } from '../api';
import { spacing, useTheme } from '../theme';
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
  const { colors } = useTheme();
  const hasCriteria = Boolean(value.place || value.type || value.types?.length || value.budget);
  const [open, setOpen] = useState(hasCriteria);
  const [preview, setPreview] = useState<{ total: number; summary: string; alertsEligible: boolean; usingDefaultFx: string[] } | null>(null);
  const [placeSuggestions, setPlaceSuggestions] = useState<{ id: string; kind: string; label: string }[]>([]);
  const seqRef = useRef(0);
  const placeSeqRef = useRef(0);
  useEffect(() => { if (hasCriteria) setOpen(true); }, [hasCriteria]);

  useEffect(() => {
    const q = (value.place ?? '').trim();
    if (q.length < 2) { setPlaceSuggestions([]); return; }
    const seq = ++placeSeqRef.current;
    const timer = setTimeout(() => {
      api.placeSuggest(q)
        .then((res) => {
          if (placeSeqRef.current !== seq) return;
          const items = (res.items || []).slice(0, 6).map((it) => ({
            id: `${it.kind}:${it.id}`,
            kind: it.kind,
            label: (lang === 'ar' ? it.name_ar || it.name_en : it.name_en || it.name_ar) || '',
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

  useEffect(() => {
    if (!hasCriteria) { setPreview(null); return; }
    const seq = ++seqRef.current;
    const timer = setTimeout(() => {
      const kind: ApiLead['kind'] = tenant ? 'tenant' : 'buyer';
      api.previewLeadRequest({ kind, requestCriteria: value })
        .then((res) => {
          if (seqRef.current !== seq) return;
          setPreview(res.empty ? null : { total: res.total, summary: res.summary, alertsEligible: res.alertsEligible, usingDefaultFx: res.usingDefaultFx });
        })
        .catch(() => { if (seqRef.current === seq) setPreview(null); });
    }, 450);
    return () => clearTimeout(timer);
  }, [hasCriteria, tenant, value.place, value.type, value.types?.join(','), value.budget, value.currency]);

  const currency = value.currency ?? 'EGP';
  const showDefaultFx = preview && currency !== 'EGP' && preview.usingDefaultFx.includes(currency);
  return (
    <View style={{ gap: spacing.sm }}>
      {expanded
        ? <Text style={{ color: colors.text, fontWeight: '600' }}>{t(lang, 'leadRequestOptional')}</Text>
        : <Button variant="secondary" size="sm" onPress={() => setOpen(!open)} label={t(lang, 'leadRequestOptional')} />}
      {(open || expanded) && <>
        <Field label={t(lang, 'requestPlace')} value={value.place ?? ''}
          onChangeText={(place) => onChange({ ...value, place })} maxLength={120} />
        {placeSuggestions.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {placeSuggestions.map((s) => (
              <Pressable key={s.id} onPress={() => { setPlaceSuggestions([]); onChange({ ...value, place: s.label }); }}
                style={{
                  paddingHorizontal: spacing.sm,
                  paddingVertical: 5,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                }}>
                <Text style={{ color: colors.text, fontSize: 12 }}>
                  {s.kind === 'compound' ? '🏘 ' : s.kind === 'subzone' ? '📍 ' : '🗺 '}{s.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Text>{t(lang, 'requestUnitType')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {GROUPS.map((g) => {
            const active = g.items.length > 0 && g.items.every((k) => selectedTypes.includes(k)) && selectedTypes.length === g.items.length;
            return (
              <Pressable key={g.key} onPress={() => applyGroup(g.items)}
                style={{
                  paddingHorizontal: spacing.sm,
                  paddingVertical: 5,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: active ? colors.primary : colors.border,
                  backgroundColor: active ? colors.primarySoft ?? colors.primary : 'transparent',
                }}>
                <Text style={{ color: active ? colors.primaryInk : colors.muted, fontSize: 12 }}>
                  {lang === 'ar' ? g.ar : g.en}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {[{ value: '', label: t(lang, 'requestAnyType') }, ...options(PROPERTY_TYPES, lang)].map((opt) => {
            const active = opt.value === '' ? selectedTypes.length === 0 : selectedTypes.includes(opt.value);
            return (
              <Pressable key={opt.value || '__any'} onPress={() => toggleType(opt.value)}
                style={{
                  paddingHorizontal: spacing.sm,
                  paddingVertical: 6,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: active ? colors.primary : colors.border,
                  backgroundColor: active ? colors.primary : colors.card,
                }}>
                <Text style={{ color: active ? colors.card : colors.text, fontSize: 13 }}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Field label={t(lang, tenant ? 'requestMaxRent' : 'requestMaxPurchase')}
          value={value.budget ?? ''} onChangeText={(budget) => onChange({ ...value, budget })} keyboardType="number-pad" maxLength={12} />
        <Text>{t(lang, 'requestCurrency')}</Text>
        <Chips value={currency}
          options={['EGP', 'USD', 'EUR'].map((c) => ({ value: c, label: c }))}
          onChange={(c) => onChange({ ...value, currency: c })} />
        {preview ? (
          <View style={{ gap: 2 }}>
            <Text style={{ color: colors.text, fontSize: 13 }}>
              {`${preview.summary} · ${preview.total} ${t(lang, 'matchesN')}${showDefaultFx ? ` · ${t(lang, 'requestDefaultFx')}` : ''}`}
            </Text>
            <Text style={{ color: preview.alertsEligible ? colors.primaryInk : colors.muted, fontSize: 12 }}>
              {t(lang, preview.alertsEligible ? 'requestAlertsWillTurnOn' : 'requestAlertsBlockedShort')}
            </Text>
          </View>
        ) : null}
        <Text style={{ color: colors.muted, fontSize: 12 }}>{t(lang, 'requestAlertRule')}</Text>
      </>}
    </View>
  );
}
