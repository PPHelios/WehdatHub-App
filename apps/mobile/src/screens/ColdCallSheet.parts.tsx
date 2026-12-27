// Split out of ColdCallSheetScreen: same code, smaller files.
import React from 'react';
import { type InfiniteData } from '@tanstack/react-query';
import type { ColdCallRow, ColdCallSheetPage, ColdCallStatus, ColdCallUnitFields, Lang } from '@wehdathub/shared';
import { t, type StringKey } from '../i18n';
import { ALL_TYPES, labelOf } from '../unitOptions';

export type StatusTab = 'all' | ColdCallStatus;

export const STATUS_TABS: StatusTab[] = ['all', 'unworked', 'no_answer', 'call_back', 'not_interested', 'wrong_number', 'converted', 'existing_lead', 'need_unit', 'unit_collected', 'do_not_contact', 'removed'];

export const STATUS_KEY: Record<ColdCallStatus, StringKey> = {
  unworked: 'cc_unworked',
  no_answer: 'cc_no_answer',
  call_back: 'cc_call_back',
  not_interested: 'cc_not_interested',
  wrong_number: 'cc_wrong_number',
  existing_lead: 'cc_existing_lead',
  converted: 'cc_converted',
  need_unit: 'cc_need_unit',
  unit_collected: 'cc_unit_collected',
  do_not_contact: 'cc_do_not_contact',
  removed: 'cc_removed',
};

/** "Villa · 300 m² · 4 bedrooms · 15,000,000 EGP" from the sheet's property columns (no names, phones or notes). */
export function unitSummary(f: ColdCallUnitFields, lang: Lang): string {
  const en = lang === 'en';
  return [
    f.property_type ? (labelOf(ALL_TYPES, f.property_type, lang) ?? f.property_type.replace(/_/g, ' ')) : null,
    f.area_value ? `${f.area_value} ${en ? 'm²' : 'م²'}` : null,
    f.bedrooms != null ? `${f.bedrooms} ${t(lang, 'cc_bedrooms')}` : null,
    f.price_value ? `${f.price_value.toLocaleString('en')} ${f.currency ?? (en ? 'EGP' : 'جنيه')}` : null,
  ].filter(Boolean).join(' · ');
}

export const STATUS_TONE: Record<ColdCallStatus, 'primary' | 'neutral' | 'ok' | 'warn' | 'bad'> = {
  unworked: 'neutral',
  no_answer: 'neutral',
  call_back: 'warn',
  not_interested: 'neutral',
  wrong_number: 'bad',
  existing_lead: 'primary',
  converted: 'ok',
  need_unit: 'warn',
  unit_collected: 'ok',
  do_not_contact: 'bad',
  removed: 'bad',
};

export const QUICK_OUTCOMES = [
  { status: 'no_answer', icon: 'phone' },
  { status: 'not_interested', icon: 'cross' },
  { status: 'wrong_number', icon: 'alert' },
  { status: 'do_not_contact', icon: 'ban' },
] as const;

export const CB_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

/** Replaces a single ColdCallRow inside any cached pages of the given sheet. */
export function patchCachedRow(
  data: InfiniteData<ColdCallSheetPage> | undefined,
  updated: ColdCallRow,
): InfiniteData<ColdCallSheetPage> | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((p) => ({
      ...p,
      rows: p.rows.map((r) => (r.id === updated.id ? updated : r)),
    })),
  };
}
