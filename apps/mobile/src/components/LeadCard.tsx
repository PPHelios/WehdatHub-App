import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ApiLead, Lang } from '@wehdathub/shared';
import { rowDate } from '../dates';
import { useAuth } from '../auth';
import { stageLabel, t } from '../i18n';
import { greenGradient, radius, spacing, typeScale, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Chevron, Icon } from './Icon';
import { looksLikePhone, PhoneText } from './PhoneText';
import { Pill } from './Pill';
import { Avatar, hidesAvatar, useRoleRing } from './Avatar';

/** Stage pill colour: won green, lost/junk muted, future calm, reservation and negotiation warm. */
export const stageTone = (stage: string): 'ok' | 'warn' | 'accent' | 'neutral' | 'primary' =>
  stage === 'won' || stage === 'new' ? 'ok' : stage === 'negotiation' || stage === 'reservation' ? 'warn' : stage === 'lost' || stage === 'junk' ? 'neutral' : stage === 'future_opportunity' ? 'accent' : 'primary';

export const LeadCard = memo(function LeadCardView({ lead, lang, phoneVisibility = 'masked', selected, disabled = false, onPress, onLongPress }: {
  lead: ApiLead;
  lang: Lang;
  phoneVisibility?: 'masked' | 'full' | 'hidden';
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const { colors } = useTheme();
  const meId = useAuth((s) => s.broker?.id);
  const ring = useRoleRing(lead.assigneeRole);
  const phone =phoneVisibility === 'hidden' ? null : lead.phones[0];
  const due = lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt) : null;
  const overdue = due !== null && due.getTime() < Date.now();
  return (
    <Pressable testID={`lead-card-${lead.ref}`} accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
      onPress={onPress} onLongPress={onLongPress}
      style={({ pressed }) => [styles.card, { backgroundColor: selected ? colors.primarySoft : colors.card, borderColor: selected ? colors.primary : colors.border, ...(overdue && { borderStartWidth: 4, borderStartColor: colors.badInk }), opacity: disabled ? 0.6 : pressed ? 0.84 : 1 }]}>
      <View style={styles.content}>
        {looksLikePhone(lead.name)
          ? <PhoneText value={lead.name!} style={[styles.name, { color: colors.text }]} numberOfLines={2} />
          : <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>{lead.name || lead.ref}</Text>}
        <View style={styles.chips}>
          <Pill tone={stageTone(lead.stage)} label={stageLabel(lang, lead.stage)} />
          {lead.name && lead.name !== lead.ref ? <Pill label={lead.ref} /> : null}
          {lead.lastCallOutcome === 'no_answer' ? <Pill testID={`lead-card-noanswer-${lead.ref}`} tone="warn" label={t(lang, 'noAnswerMark')} /> : null}
        </View>
        {phone ? <PhoneText testID={`lead-card-phone-${lead.ref}`} value={phoneVisibility === 'full' ? phone : `•••${phone.slice(-4)}`} style={[styles.caption, { color: colors.muted }]} /> : null}
        {lead.assignee || phoneVisibility !== 'hidden' ? (
          <View style={styles.assignee}>
            {lead.assignee ? <Avatar name={lead.assignee} uri={lead.assigneeAvatarUrl} size={28} ring={ring} hidden={hidesAvatar(lead.assigneeRole)} /> : null}
            <Text testID={`lead-assignee-${lead.ref}`} numberOfLines={1} style={[styles.caption, styles.assigneeName, { color: colors.text }]}>{lead.assigneeId && lead.assigneeId === meId ? t(lang, 'you') : lead.assignee ?? t(lang, 'unassigned')}</Text>
            {lead.assigneeTeamLeadName ? <Pill testID={`lead-team-${lead.ref}`} label={`${t(lang, 'teamOf')} ${lead.assigneeTeamLeadName}`} /> : null}
          </View>
        ) : null}
        {lead.source ? (
          <Text testID={`lead-attr-${lead.ref}`} style={[styles.caption, { color: colors.muted }]} numberOfLines={1}>{lead.source}</Text>
        ) : null}
        {due ? <View style={styles.due}>
          <Icon name="calendar" color={overdue ? colors.danger : colors.primaryInk} size={14} />
          <Text style={[styles.caption, styles.dueText, { color: overdue ? colors.danger : colors.primaryInk }]}>{overdue ? `${t(lang, 'tabOverdue')} · ` : ''}{rowDate(lang, due)}</Text>
        </View> : null}
      </View>
      {selected === undefined ? <Chevron rtl={lang === 'ar'} color={colors.muted} /> : (
        <View style={[styles.check, { borderColor: selected ? colors.primary : colors.border }, selected && greenGradient]}>
          {selected ? <Icon name="check" color={colors.onPrimary} size={14} /> : null}
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.card },
  content: { flex: 1, minWidth: 0, gap: spacing.xs },
  name: { fontSize: typeScale.body.fontSize, fontWeight: '800' },
  assignee: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  assigneeName: { flexShrink: 1, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  caption: { fontSize: typeScale.caption.fontSize, fontVariant: ['tabular-nums'] },
  due: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dueText: { flex: 1, fontWeight: '600' },
  check: { width: 22, height: 22, borderWidth: 1, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
});
