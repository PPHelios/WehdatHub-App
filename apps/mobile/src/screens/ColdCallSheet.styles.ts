// Split out of ColdCallSheetScreen: same code, smaller files.
import { StyleSheet } from 'react-native';
import { radius, spacing } from '../theme';

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  person: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  topBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: spacing.sm },
  notesToggleRow: { paddingTop: spacing.xs },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  toolsRow: { gap: spacing.xs, paddingVertical: 2 },
  queueStrip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.md, borderWidth: 1 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1 },
  tabsRow: { gap: spacing.xs, paddingVertical: spacing.xs },
  tabChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: 999, borderWidth: 1 },
  list: { padding: spacing.lg },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm, marginBottom: spacing.md },
  rowHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  crossBox: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md, borderWidth: 1 },
  noteBox: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md },
  sectionDivider: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, gap: spacing.xs },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  outcomeBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md, borderWidth: 1 },
  outcomeInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  footerBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quietRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  modalBody: { gap: spacing.sm, marginTop: spacing.sm },
  pickerScroll: { maxHeight: 520 },
  routeRow: { flexDirection: 'row', gap: spacing.sm },
  routeBtn: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1 },
});
