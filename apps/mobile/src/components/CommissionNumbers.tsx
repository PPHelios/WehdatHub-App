import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { CommissionNumbers as Numbers, CommissionView, Lang, MinorByCurrency } from '@wehdathub/shared';
import { t } from '../i18n';
import { spacing } from '../theme';
import { formatMinor } from './DealMoneySheet';
import { KpiTile, type BadgeTone } from './SectionCard';

const VIEWS = ['collected', 'owed', 'late', 'payout', 'office'] as const;
export const COMMISSION_LABEL = { collected: 'cmCollected', owed: 'cmOwed', late: 'cmLate', payout: 'cmPayout', office: 'cmOffice' } as const;
export const COMMISSION_HELP = { collected: 'cmCollectedHelp', owed: 'cmOwedHelp', late: 'cmLateHelp', payout: 'cmPayoutHelp', office: 'cmOfficeHelp' } as const;

/** "50,000 EGP · 1,000 USD"; zero shows as "0 EGP". */
export const amounts = (m: MinorByCurrency | null) => Object.entries(m ?? {}).map(([currency, minor]) => formatMinor(minor, currency)).join(' · ') || formatMinor('0', 'EGP');
export const dealCount = (lang: Lang, n: number) => (n === 1 ? t(lang, 'cmDealOne') : t(lang, 'cmDeals').replace('{n}', String(n)));

/** The five commission numbers, the same as the website's; a tap opens the deals that add up to that number. */
export function CommissionNumbers({ data, lang, solo, view, onPick }: { data: Numbers; lang: Lang; solo: boolean; view?: CommissionView; onPick: (view: CommissionView) => void }) {
  const count = (v: CommissionView) => (v === 'owed' || v === 'late' ? data.counts[v] : 0);
  const tone = (v: CommissionView): BadgeTone => (v === 'late' && data.counts.late ? 'critical' : 'neutral');
  // What the office keeps is the owner's; a lone broker sees a payout only when another office is owed.
  const shown = VIEWS.filter((v) => data.summary[v] && !(solo && v === 'payout' && !Object.keys(data.summary.payout ?? {}).length));
  return (
    <View style={styles.grid}>
      {shown.map((v) => {
        const foreign = Object.keys(data.summary[v] ?? {}).length > 1 && data.estimates[v] != null;
        const hint = [foreign ? `≈ ${formatMinor(`${data.estimates[v]}00`, 'EGP')}` : '', count(v) ? dealCount(lang, count(v)) : ''].filter(Boolean).join(' · ');
        const label = solo && v === 'payout' ? t(lang, 'cmPayoutSolo') : solo && v === 'office' ? t(lang, 'cmOfficeSolo') : t(lang, COMMISSION_LABEL[v]);
        return <KpiTile key={v} keepZero testID={`cm-${v}`} label={label} value={amounts(data.summary[v])} hint={hint || undefined}
          tone={tone(v)} selected={view ? v === view : undefined} onPress={() => onPick(v)} />;
      })}
    </View>
  );
}

/** Brokers with no rate count as earning everything, which hides the office's share. Empty when every broker has one. */
export const noRateText = (data: Numbers, lang: Lang) => (data.noRate.length
  ? t(lang, 'cmNoRate').replace('{names}', data.noRate.slice(0, 5).map((b) => b.name).join(lang === 'ar' ? '، ' : ', ')) : '');

const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } });
