// Split out of DealsScreens: same code, smaller files.
import { StyleSheet } from 'react-native';
import { spacing } from '../theme';

export const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.md },
  listPad: { padding: spacing.lg },
  item: { marginBottom: spacing.md },
  head: { gap: spacing.md, marginBottom: spacing.md },
  footer: { padding: spacing.lg },
  cardGap: { gap: spacing.xs },
  flex1: { flex: 1 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  statusFilters: { gap: spacing.xs },
  dealItem: { marginBottom: spacing.xl },
  dealCard: { gap: spacing.md },
  dealHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  moneyBox: { padding: spacing.md, borderRadius: 8, gap: spacing.xs },
  summaryBreakdown: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  devRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  devCopy: { flex: 1, gap: spacing.xs },
  opens: { maxHeight: 360 },
});
