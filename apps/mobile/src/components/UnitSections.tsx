import React from 'react';
import { PressableScale } from './PressableScale';
import { Expandable } from './Expandable';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { Chevron } from './Icon';
import { BusySwitch } from './BusySwitch';
import { currencyLabel } from '@wehdathub/shared';
import type { Lang, UnitFields } from '@wehdathub/shared';
import { ux } from '../unitExtraText';
import { uf } from '../unitFormText';
import { readArea, readPhone, readPrice, readSum, plain, withCommas } from '../readback';
import { FINISHING, FURNISHING, PROPERTY_TYPES, options } from '../unitOptions';
import { sizeShows } from '../unitRules';
import { api } from '../api';
import { t } from '../i18n';
import { spacing, typeScale, useTheme } from '../theme';
import { Chips } from './Chips';
import { sx } from '../sharedStyles';
import { DateField } from './DayPicker';

// The four sections of the add/edit unit form (docs/plans/unified-unit-box.md, section 5). The place box is in the first one.

type FieldFn = (k: string, label: string, extra?: { phone?: boolean } & Record<string, unknown>) => React.ReactElement;
export interface SectionProps {
  fields: UnitFields;
  set: (k: string, v: string | string[] | boolean | undefined) => void;
  field: FieldFn;
  lang: Lang;
}

const str = (v: UnitFields[string]): string => (typeof v === 'string' ? v : '');
const PLAN_ROWS = [1, 2, 3];
const FREQUENCIES = [
  { value: 'monthly', ar: 'شهري', en: 'Monthly' }, { value: 'quarterly', ar: 'ربع سنوي', en: 'Quarterly' },
  { value: 'semi_annual', ar: 'نصف سنوي', en: 'Semi-annual' }, { value: 'annual', ar: 'سنوي', en: 'Annual' },
];

/** A section's number, title and one-line hint. */
export function SectionHead({ n, title, hint }: { n?: number; title: string; hint?: string }) {
  const { colors, fills } = useTheme();
  return (
    <View style={styles.head}>
      <View style={styles.headRow}>
        {n !== undefined ? <View style={[styles.num, fills.action]}><Text style={[{ color: colors.onPrimary }, sx.fontWeight800]}>{n}</Text></View> : null}
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
      </View>
      {hint ? <Text style={{ color: colors.muted }}>{hint}</Text> : null}
    </View>
  );
}

/** A labelled switch row. */
export function SwitchRow({ label, value, onChange, testID }: { label: string; value: boolean; onChange: (v: boolean) => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.switchRow}>
      <Text style={[styles.flex, { color: colors.text }]}>{label}</Text>
      <BusySwitch testID={testID} value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors.fieldBorder }} />
    </View>
  );
}

const Label = ({ children }: { children: string }) => {
  const { colors } = useTheme();
  return <Text style={[styles.label, { color: colors.text }]}>{children}</Text>;
};

/** Section 2: price and size. Land, garden and roof show by unit type; a field that has a value always shows. */
export function SizeSection({ fields, set, field, lang }: SectionProps) {
  const L = uf(lang);
  const x = ux(lang);
  const rent = fields.listing_type === 'rent';
  const type = str(fields.property_type);
  return (
    <View style={styles.stack}>
      {field('price_value', rent ? L.rentLabel : L.priceLabel, { keyboardType: 'numbers-and-punctuation', hint: readPrice(str(fields.price_value), lang), value: withCommas(str(fields.price_value)), onChangeText: (v: string) => set('price_value', plain(v)) })}
      <Label>{x.currency}</Label>
      <Chips options={['EGP', 'USD', 'EUR'].map((c) => ({ value: c, label: currencyLabel(c, lang) }))} value={str(fields.currency) || 'EGP'} onChange={(v) => set('currency', v === 'EGP' ? '' : v)} />
      {rent ? (
        <>
          <Label>{x.rentPeriod}</Label>
          <Chips options={[{ value: 'monthly', label: x.monthly }, { value: 'yearly', label: x.yearly }]} value={str(fields.rent_period) as 'monthly' | 'yearly' | ''} onChange={(v) => set('rent_period', v)} />
        </>
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>{field('area_value', t(lang, 'iC_areaM2'), { keyboardType: 'decimal-pad', hint: readArea(str(fields.area_value), str(fields.price_value), ['land', 'farm'].includes(type), lang) })}</View>
        <View style={styles.flex}>{field('bedrooms', t(lang, 'iC_bedrooms'), { keyboardType: 'number-pad' })}</View>
      </View>
      <View style={styles.row}>
        <View style={styles.flex}>{field('bathrooms', t(lang, 'iC_bathrooms'), { keyboardType: 'number-pad' })}</View>
        {sizeShows('floor_level', type, fields) ? <View style={styles.flex}>{field('floor_level', t(lang, 'iC_floor'), { keyboardType: 'number-pad' })}</View> : null}
      </View>
      {sizeShows('land_area', type, fields) ? field('land_area', L.landLabel, { keyboardType: 'decimal-pad' }) : null}
      <View style={styles.row}>
        {sizeShows('garden_area', type, fields) ? <View style={styles.flex}>{field('garden_area', L.gardenLabel, { keyboardType: 'decimal-pad' })}</View> : null}
        {sizeShows('roof_area', type, fields) ? <View style={styles.flex}>{field('roof_area', L.roofLabel, { keyboardType: 'decimal-pad' })}</View> : null}
      </View>
      <Label>{t(lang, 'iC_finishing')}</Label>
      <Chips options={options(FINISHING, lang)} value={str(fields.finishing)} onChange={(v) => set('finishing', v)} />
      <Label>{t(lang, 'iC_furnishing')}</Label>
      <Chips options={options(FURNISHING, lang)} value={str(fields.furnishing)} onChange={(v) => set('furnishing', v)} />
    </View>
  );
}

/** Section 3: delivery and payment. Off for a rental. The payment tabs (resale or primary) set the market, as on the website. */
export function DeliverySection({ fields, set, field, lang }: SectionProps) {
  const L = uf(lang);
  const x = ux(lang);
  const primary = fields.market === 'primary';
  const { colors } = useTheme();
  const hasDeliveryDate = Boolean(str(fields.delivery_year) || str(fields.delivery_quarter));
  const hasInst = Boolean(str(fields.down_payment_value) || str(fields.remaining_amount) || str(fields.installment_value) || str(fields.installments_end) || str(fields.payment_frequency));
  const [delMode, setDelMode] = React.useState<'ready' | 'later' | ''>(() => (fields.is_ready === '1' ? 'ready' : hasDeliveryDate ? 'later' : ''));
  const [payMode, setPayMode] = React.useState<'cash' | 'inst' | ''>(() => (hasInst ? 'inst' : ''));
  // Sync open state when loaded/extracted values appear after mount.
  React.useEffect(() => {
    if (fields.is_ready === '1') setDelMode('ready');
    else if (hasDeliveryDate) setDelMode('later');
  }, [fields.is_ready, hasDeliveryDate]);
  React.useEffect(() => {
    if (hasInst) setPayMode('inst');
  }, [hasInst]);
  return (
    <View style={styles.stack}>
      <Label>{L.deliveryChoice}</Label>
      <Chips
        options={[{ value: 'ready', label: t(lang, 'iC_readyMove') }, { value: 'later', label: L.deliveryLater }]}
        value={delMode}
        onChange={(v) => {
          const next = v as 'ready' | 'later' | '';
          setDelMode(next);
          set('is_ready', next === 'ready' ? '1' : '');
        }}
        testID="f-is_ready"
      />
      <Expandable open={delMode === 'later'}>
        <View style={styles.row}>
          <View style={styles.flex}>{field('delivery_year', t(lang, 'iC_deliveryYear'), { keyboardType: 'number-pad' })}</View>
          <View style={styles.flex}>
            <Label>{x.quarter}</Label>
            <Chips options={['1', '2', '3', '4'].map((q) => ({ value: q, label: `Q${q}` }))} value={str(fields.delivery_quarter)} onChange={(v) => set('delivery_quarter', v)} />
          </View>
        </View>
      </Expandable>
      <Label>{primary ? x.payment : L.payChoice}</Label>
      {/* New primary units are not added: the resale/primary choice shows only for a unit that already is primary. */}
      {primary ? <Chips options={[{ value: 'resale', label: t(lang, 'iC_resaleInst') }, { value: 'primary', label: t(lang, 'iC_primaryDev') }]} value="primary" onChange={(v) => set('market', v)} testID="f-market" /> : null}
      {primary ? (
        <View style={styles.stack}>
          {field('cash_price', t(lang, 'iC_cashPrice'), { keyboardType: 'decimal-pad', hint: readPrice(str(fields.cash_price), lang), value: withCommas(str(fields.cash_price)), onChangeText: (v: string) => set('cash_price', plain(v)) })}
          <View style={styles.row}>
            <View style={styles.flex}>{field('maintenance_pct', x.maintPct, { keyboardType: 'decimal-pad' })}</View>
            <View style={styles.flex}>{field('maintenance_terms', x.maintTerms)}</View>
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>{field('project', x.project)}</View>
            <View style={styles.flex}>{field('developer', x.developer)}</View>
          </View>
          {PLAN_ROWS.map((i) => (
            <View key={i} style={styles.plan}>
              <Text style={[{ color: colors.muted }, sx.fontWeight700]}>{t(lang, 'iC_planN').replace('{n}', String(i))}</Text>
              <View style={styles.row}>
                <View style={styles.flex}>{field(`plan_down_${i}`, t(lang, 'iC_downPct'), { keyboardType: 'decimal-pad' })}</View>
                <View style={styles.flex}>{field(`plan_years_${i}`, t(lang, 'iC_years'), { keyboardType: 'decimal-pad' })}</View>
              </View>
              <Chips options={FREQUENCIES.map((f) => ({ value: f.value, label: lang === 'en' ? f.en : f.ar }))} value={str(fields[`plan_freq_${i}`]) as never} onChange={(v) => set(`plan_freq_${i}`, v)} />
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.stack}>
          <Chips
            options={[{ value: 'cash', label: L.payCash }, { value: 'inst', label: L.payInst }]}
            value={payMode}
            onChange={(v) => setPayMode(v as 'cash' | 'inst' | '')}
            testID="f-pay_mode"
          />
          <Expandable open={payMode === 'inst'}>
            <View style={styles.stack}>
              <View style={styles.row}>
                <View style={styles.flex}>{field('down_payment_value', L.paidCashShort, { keyboardType: 'numbers-and-punctuation', hint: readPrice(str(fields.down_payment_value), lang), value: withCommas(str(fields.down_payment_value)), onChangeText: (v: string) => set('down_payment_value', plain(v)) })}</View>
                <View style={styles.flex}>{field('remaining_amount', t(lang, 'iC_remainingInst'), { keyboardType: 'numbers-and-punctuation', hint: readSum(str(fields.down_payment_value), str(fields.remaining_amount), lang) || readPrice(str(fields.remaining_amount), lang), value: withCommas(str(fields.remaining_amount)), onChangeText: (v: string) => set('remaining_amount', plain(v)) })}</View>
              </View>
              <View style={styles.row}>
                <View style={styles.flex}>{field('installment_value', x.installment, { keyboardType: 'decimal-pad', hint: readPrice(str(fields.installment_value), lang), value: withCommas(str(fields.installment_value)), onChangeText: (v: string) => set('installment_value', plain(v)) })}</View>
                <View style={styles.flex}><DateField testID="unit-installments_end" lang={lang} label={x.last} value={str(fields.installments_end)} onChange={(v) => set('installments_end', v)} /></View>
              </View>
              <Label>{x.freq}</Label>
              <Chips options={FREQUENCIES.map((f) => ({ value: f.value, label: lang === 'en' ? f.en : f.ar }))} value={str(fields.payment_frequency) as never} onChange={(v) => set('payment_frequency', v)} />
            </View>
          </Expandable>
        </View>
      )}
    </View>
  );
}

/** Section 4: the owner and the notes (never shown to clients), and the client description. */
export function OwnerSection({ fields, set, field, lang, expanded }: SectionProps & { expanded: boolean }) {
  const L = uf(lang);
  const x = ux(lang);
  const [more, setMore] = React.useState(expanded);
  const { colors } = useTheme();
  // A phone that is already one of the broker's clients fills the owner's name and the lead code (only fields still empty).
  const latest = React.useRef(fields);
  latest.current = fields;
  const [found, setFound] = React.useState('');
  const phoneDigits = plain(str(fields.owner_phone));
  React.useEffect(() => {
    setFound('');
    if (!/^(20)?0?1[0125]\d{8}$/.test(phoneDigits)) return undefined;
    let live = true;
    const h = setTimeout(() => {
      api.ownerLookup?.(phoneDigits).then((r) => {
        if (!live || !r?.found || !r.ref) return;
        const f = latest.current;
        if (!str(f.owner_name).trim() && f.owner_name_from_phone !== '1' && r.name) set('owner_name', r.name);
        if (!str(f.owner_lead).trim()) set('owner_lead', r.ref);
        setFound(`🔗 ${r.name ? `${r.name} · ` : ''}${r.ref}`);
      }).catch(() => undefined);
    }, 500);
    return () => { live = false; clearTimeout(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phoneDigits]);
  return (
    <View style={styles.stack}>
      <Text style={{ color: colors.muted }}>{L.ownerPrivate}</Text>
      {field('owner_name', t(lang, 'iC_owner'))}
      {field('owner_phone', t(lang, 'iC_ownerPhone'), { phone: true, hint: [readPhone(str(fields.owner_phone)), found].filter(Boolean).join('  ') || undefined })}
      <SwitchRow label={t(lang, 'iC_noNamePhone')} value={fields.owner_name_from_phone === '1'} onChange={(v) => set('owner_name_from_phone', v ? '1' : '')} testID="f-owner_name_from_phone" />
      {field('owner_lead', x.ownerLead, { autoCapitalize: 'characters', autoCorrect: false, placeholder: 'L-0042' })}
      <PressableScale soft accessibilityRole="button" testID="more-details" accessibilityState={{ expanded: more }} onPress={() => setMore((m) => !m)} style={[styles.more, styles.moreDisclosure]}>
        <Chevron rtl={lang === 'ar'} color={colors.primaryInk} expanded={more} />
        <Text style={[{ color: colors.primaryInk }, sx.fontWeight700]}>{L.moreDetails}</Text>
      </PressableScale>
      <Expandable open={more}>
        <View style={styles.stack}>
          {field('commission', x.commission)}
          {field('co_broker', x.coBroker)}
          {field('unit_no', t(lang, 'iC_unitNo'), { autoCorrect: false })}
          {field('address', t(lang, 'iC_addressAgency'))}
          {field('pin', t(lang, 'iC_mapsLink'), { autoCapitalize: 'none', autoCorrect: false })}
        </View>
      </Expandable>
      {field('notes', t(lang, 'iC_notes'), { multiline: true })}
      {/* Auto-generated from the unit's fields (read-only so it never disagrees with search) + optional client extras. */}
      {field('clean_summary', L.description, { multiline: true, editable: false, testID: 'clean-summary', style: { backgroundColor: colors.cardSubtle, color: colors.muted } })}
      {field('description_extra', L.descExtra, { multiline: true, maxLength: 300, placeholder: L.descExtraPh, testID: 'description-extra' })}
    </View>
  );
}

/** The property types the form offers (roof included), with their labels in the app language. */
export const typeOptions = (lang: Lang) => options(PROPERTY_TYPES, lang);

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  head: { gap: spacing.xs, marginTop: spacing.md },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: typeScale.heading.fontSize, fontWeight: '700' },
  label: { fontSize: typeScale.body.fontSize, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  plan: { gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  moreDisclosure: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  more: { minHeight: 44, justifyContent: 'center' },
});
