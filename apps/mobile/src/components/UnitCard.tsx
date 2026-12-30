import React, { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { currencyLabel, formatEgp, formatUnitPrice } from '@wehdathub/shared';
import type { ApiUnit, ApiUnitListItem, Lang } from '@wehdathub/shared';
import { t } from '../i18n';
import { isSoloAccount } from '../soloAccount';
import { featureChip } from '../featureLabels';
import { ALL_TYPES, FINISHING, FURNISHING, labelOf } from '../unitOptions';
import { floorFact } from '../unitRules';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Pill } from './Pill';
import { usePhotoGlide } from './SharedPhoto';
import { SmartImage } from './SmartImage';

/** Width of the full-height leading photo; the card's height follows its content. */
export const UNIT_PHOTO_WIDTH = 104;
const FRESH_DAYS = 14;
const GAP = spacing.xs;

/** Price split into the number and its muted tail (currency, rent period), built from formatUnitPrice so USD/EUR stay right. */
export function splitPrice(unit: ApiUnit, lang: Lang): { amount: string; unitLabel: string } | null {
  const full = formatUnitPrice(unit.price, { currency: unit.currency, lang, dealType: unit.dealType, rentPeriod: unit.rentPeriod, fallbackText: unit.priceText });
  if (!full) return null;
  if (unit.price === null) return { amount: full, unitLabel: '' };
  const amount = formatEgp(unit.price);
  return { amount, unitLabel: full.slice(amount.length).trim() };
}

/** "2d ago" label and whether it is fresh, from `updatedAt`; null when the unit has none. */
export function updateInfo(unit: ApiUnit, lang: Lang, now = Date.now()): { label: string; fresh: boolean } | null {
  const ts = unit.updatedAt ? Date.parse(unit.updatedAt) : NaN;
  if (!Number.isFinite(ts)) return null;
  const days = Math.max(0, Math.floor((now - ts) / 86_400_000));
  const label = days === 0 ? t(lang, 'ago0') : days === 1 ? t(lang, 'ago1') : days === 2 ? t(lang, 'ago2') : t(lang, days <= 10 ? 'agoFew' : 'agoMany').replace('{n}', String(days));
  return { label, fresh: days <= FRESH_DAYS };
}

export function UpdateLabel({ unit, lang }: { unit: ApiUnit; lang: Lang }) {
  const { colors } = useTheme();
  const info = updateInfo(unit, lang);
  if (!info) return null;
  return (
    <View testID={`updated-${unit.code}`} style={styles.update}>
      <View style={[styles.dot, { backgroundColor: info.fresh ? colors.ok : colors.warn }]} />
      <Text variant="caption" style={{ color: colors.muted }}>{info.label}</Text>
    </View>
  );
}

export function PriceLine({ unit, lang, big }: { unit: ApiUnit; lang: Lang; big?: boolean }) {
  const { colors } = useTheme();
  const price = splitPrice(unit, lang);
  if (!price) return null;
  return (
    <Text testID={`price-${unit.code}`} variant={big ? 'title' : 'heading'} style={[styles.num, { color: colors.primaryInk }]}>
      {price.amount}
      {price.unitLabel ? <Text variant="caption" weight="regular" style={{ color: colors.muted }}>{` ${price.unitLabel}`}</Text> : null}
    </Text>
  );
}

/**
 * Whether `widths` (one chip per entry, in order) fit in two rows of `box` px. Chips wrap like a flex row with `GAP` between them.
 */
function fitsTwoRows(widths: number[], box: number): boolean {
  let rows = 1;
  let x = -GAP;
  for (const w of widths) {
    if (x + GAP + w > box) {
      rows += 1;
      x = -GAP;
    }
    if (rows > 2 || w > box) return false;
    x += GAP + w;
  }
  return true;
}

/**
 * How many feature chips show: the most that fit in two rows together with the "+N" chip (`more`) when some are left out.
 * Widths are measured on screen, so Arabic and English labels, font size and RTL all count.
 */
export function visibleFeatureCount(widths: number[], more: number, box: number): number {
  const fits = (n: number) => fitsTwoRows(n === widths.length ? widths : [...widths.slice(0, n), more], box);
  let n = widths.length;
  while (n > 0 && !fits(n)) n -= 1;
  return n;
}

/** The chips on a unit card, in logical order: finishing, furnishing, installments, delivery, private garden (apartments and chalets only). */
export function cardChips(
  unit: Pick<ApiUnitListItem, 'finishing' | 'furnishing' | 'propertyType'> & {
    features?: string[];
    downPayment?: number | null;
    installmentYears?: number | null;
    installmentValue?: number | null;
    isReady?: boolean | null;
    delivery?: { year: number; quarter: number | null } | null;
  },
  lang: Lang,
): string[] {
  const ar = lang === 'ar';
  const hasInstallments = Boolean(unit.downPayment || unit.installmentYears || unit.installmentValue);
  const delivery = unit.isReady === true
    ? t(lang, 'iC_readyMove')
    : unit.delivery?.year
      ? (ar ? `استلام ${unit.delivery.year}` : `${unit.delivery.year}`)
      : null;
  const garden = (unit.propertyType === 'apartment' || unit.propertyType === 'chalet') && unit.features?.includes('private_garden');
  return [
    unit.finishing ? labelOf(FINISHING, unit.finishing, lang) : null,
    unit.furnishing ? labelOf(FURNISHING, unit.furnishing, lang) : null,
    hasInstallments ? t(lang, 'installmentsPill') : null,
    delivery,
    garden ? featureChip('private_garden', lang).label : null,
  ].filter((x): x is string => Boolean(x));
}

/** Feature chips: two rows at most, then a "+N" chip for the ones that do not fit. Chips are measured once in a hidden row. */
function FeatureChips({ lead, testID }: { lead: string[]; testID: string }) {
  const labels = lead;
  const more = `+${labels.length}`;
  const [box, setBox] = useState(0);
  const [widths, setWidths] = useState<Record<string, number>>({});
  if (!labels.length) return null;
  const needed = [...labels, more];
  const unmeasured = needed.filter((l) => widths[l] === undefined);
  const ready = box > 0 && unmeasured.length === 0;
  const count = ready ? visibleFeatureCount(labels.map((l) => widths[l]), widths[more], box) : 0;
  const measure = (label: string) => (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setWidths((prev) => (prev[label] === w ? prev : { ...prev, [label]: w }));
  };
  return (
    <View testID={testID} style={styles.feats} onLayout={(e: LayoutChangeEvent) => setBox(e.nativeEvent.layout.width)}>
      {ready ? (
        <>
          {labels.slice(0, count).map((l, i) => <Chip key={`${i}-${l}`} label={l} style={styles.chip} textStyle={styles.chipText} />)}
          {count < labels.length ? (
            <Chip label={`+${labels.length - count}`} selected={false} style={styles.moreChip} textStyle={styles.chipText} />
          ) : null}
        </>
      ) : null}
      {!ready && unmeasured.length ? (
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={styles.measure}>
          {unmeasured.map((l, i) => <Chip key={`${i}-${l}`} testID={`feat-measure-${l}`} label={l} onLayout={measure(l)} style={styles.chip} textStyle={styles.chipText} />)}
        </View>
      ) : null}
    </View>
  );
}

/** A small outlined tag on the price row: unit code, "your unit". */
function SideTag({ label, testID, check }: { label: string; testID: string; check?: boolean }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} accessible accessibilityLabel={label} style={[styles.tag, { backgroundColor: colors.cardSubtle, borderColor: colors.border }]}>
      {check ? <Icon name="check" color={colors.text} size={10} /> : null}
      <Text variant="micro" weight="bold" style={{ color: colors.text }}>{label}</Text>
    </View>
  );
}

/**
 * Inventory card: a full-height photo at the start edge (sale/rent and type pills on top), then the price row (price, then the unit code
 * and "your unit" at the far end), title (2 lines), place, bedrooms / bathrooms / area as icon + number, finishing + feature chips,
 * and reasons / last update.
 */
export const UnitCard = memo(function UnitCardRow({ unit, lang, onPress, reasons }: { unit: ApiUnitListItem & { features?: string[] }; lang: Lang; onPress: (code: string) => void; reasons?: string[] }) {
  const { colors, elev } = useTheme();
  const solo = isSoloAccount();
  const glide = usePhotoGlide(`unit:${unit.code}`, unit.photo);
  const placeParts = [unit.district, unit.city].filter((p): p is string => Boolean(p));
  const place = placeParts.filter((p, i) => i === 0 || p.toLowerCase() !== placeParts[0].toLowerCase()).join(' · ');
  const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const parts = [unit.compound, lang === 'en' ? unit.phaseEn : unit.phase]
    .filter((x): x is string => Boolean(x))
    .filter((x, i, all) => all.findIndex((y) => sameText(y, x)) === i);
  const name = unit.compound ? parts.join(' · ') : unit.code;
  const facts = [
    unit.bedrooms !== null ? { icon: 'bed' as const, text: String(unit.bedrooms), label: `${unit.bedrooms} ${t(lang, 'beds')}` } : null,
    unit.bathrooms !== null ? { icon: 'bath' as const, text: String(unit.bathrooms), label: `${unit.bathrooms} ${t(lang, 'baths')}` } : null,
    unit.area !== null ? { icon: 'area' as const, text: `${Math.round(unit.area)} ${t(lang, 'sqm')}`, label: `${Math.round(unit.area)} ${t(lang, 'sqm')}` } : null,
    floorFact(unit, lang),
  ].filter((x): x is NonNullable<typeof x> => x !== null);
  const shown = (reasons ?? []).slice(0, 2);
  const typeLabel = unit.propertyType ? labelOf(ALL_TYPES, unit.propertyType, lang) : null;
  const deal = unit.dealType === 'sale' || unit.dealType === 'rent' ? t(lang, unit.dealType) : null;
  const perSqm = unit.dealType === 'sale' && unit.price && unit.area && unit.area > 0
    ? `${formatEgp(Math.round(unit.price / unit.area))} ${currencyLabel(unit.currency, lang)}/${t(lang, 'sqm')}`
    : null;
  const lead = cardChips(unit, lang);

  return (
    <PressableScale
      testID={`unit-card-${unit.code}`}
      accessibilityLabel={[name, ...placeParts].join(', ')}
      onPress={() => { glide.remember(); onPress(unit.code); }}
      style={[styles.card, elev('sm'), { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <View style={styles.row}>
        <View testID={unit.photo ? undefined : `no-photo-${unit.code}`} style={[styles.photoWrap, { backgroundColor: unit.photo ? colors.cardSubtle : colors.primarySoft }]}>
          {unit.photo
            ? <SmartImage key={unit.photo} uri={unit.photo} style={styles.photo} sharedTag={glide.tag} />
            : (
              <View style={styles.none}>
                <Icon name="units" color={colors.primaryInk} size={28} />
              </View>
            )}
        </View>

        <View style={styles.content}>
          <View style={styles.top}>
            <View style={styles.tags}>
              {deal ? <Pill testID={`deal-${unit.code}`} label={deal} /> : null}
              {typeLabel ? <Pill testID={`type-${unit.code}`} label={typeLabel} /> : null}
            </View>
            <View style={styles.tags}>
              <SideTag label={unit.code} testID={`code-${unit.code}`} />
              {unit.mine && !solo ? <SideTag label={t(lang, 'mine')} testID={`owner-${unit.code}`} check /> : null}
            </View>
          </View>
          <View style={styles.priceRow}>
            <View style={styles.priceBox}><PriceLine unit={unit} lang={lang} /></View>
            {perSqm ? <Text testID={`persqm-${unit.code}`} variant="caption" style={[styles.num, { color: colors.muted }]}>{perSqm}</Text> : null}
          </View>
          <View style={styles.titleGroup}>
            <Text testID={`title-${unit.code}`} variant="bodySm" weight="bold" style={{ color: colors.text }} numberOfLines={2}>{name}</Text>
            {place ? <Text testID={`place-${unit.code}`} variant="caption" style={{ color: colors.muted }} numberOfLines={1}>{place}</Text> : null}
          </View>
          {facts.length ? (
            <View style={[styles.facts, { borderTopColor: colors.border }]}>
              {facts.map((f) => (
                <View key={f.icon} accessible accessibilityLabel={f.label} style={styles.fact}>
                  <Icon name={f.icon} color={colors.muted} size={14} />
                  <Text variant="caption" weight="bold" style={[styles.num, { color: colors.muted }]}>{f.text}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {lead.length ? <FeatureChips lead={lead} testID={`feats-${unit.code}`} /> : null}
          {shown.length || updateInfo(unit, lang) ? (
            <View style={styles.bottom}>
              {shown.map((r) => <Pill key={r} tone="primary" label={r} />)}
              <UpdateLabel unit={unit} lang={lang} />
            </View>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, marginHorizontal: spacing.lg, marginBottom: spacing.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  photoWrap: { width: UNIT_PHOTO_WIDTH, alignSelf: 'stretch', minHeight: 124, position: 'relative', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  none: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.sm },
  content: { flex: 1, minWidth: 0, padding: spacing.md, gap: spacing.xs, justifyContent: 'center' },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.xs },
  priceBox: { flexShrink: 1, minWidth: 0 },
  titleGroup: { gap: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  chip: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 2 },
  moreChip: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 2, backgroundColor: 'transparent' },
  chipText: { fontSize: typeScale.micro.fontSize, lineHeight: typeScale.micro.lineHeight, fontWeight: '600' },
  num: { fontVariant: ['tabular-nums'] },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.xs, marginTop: spacing.xs },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  feats: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, marginTop: spacing.xs, overflow: 'hidden' },
  measure: { position: 'absolute', top: 0, start: 0, flexDirection: 'row', gap: GAP, opacity: 0 },
  bottom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  update: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
