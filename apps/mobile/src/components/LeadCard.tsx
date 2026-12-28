import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ApiLead, Lang } from '@wehdathub/shared';
import { rowDate } from '../dates';
import { sourceLabel } from '../sourceLabel';
import { useAuth } from '../auth';
import { isSoloAccount } from '../soloAccount';
import { stageLabel, t } from '../i18n';
import { radius, spacing, useTheme } from '../theme';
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
  const { colors, fills } = useTheme();
  const meId = useAuth((s) => s.broker?.id);
  const ring = useRoleRing(lead.assigneeRole);
  const phone =phoneVisibility === 'hidden' ? null : lead.phones[0];
  const due = lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt) : null;
  const overdue = due !== null && due.getTime() < Date.now();
  // A lead with no name shows its number as the title: don't print it twice.
  const nameIsPhone = looksLikePhone(lead.name);
  const phoneRepeats = nameIsPhone && phoneVisibility === 'full' && phone !== null && phone !== undefined && lead.name!.replace(/\D/g, '').endsWith(phone.replace(/\D/g, '').slice(-10));
  const solo = isSoloAccount();
  const showAssignee = !solo && (!!lead.assignee || phoneVisibility !== 'hidden');
  return (
    <Pressable testID={`lead-card-${lead.ref}`} accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
      onPress={onPress} onLongPress={onLongPress}
      style={({ pressed }) => [styles.card, { backgroundColor: selected ? colors.primarySoft : colors.card, borderColor: selected ? colors.primary : colors.border, ...(overdue && { borderStartWidth: 4, borderStartColor: colors.badInk }), opacity: disabled ? 0.6 : pressed ? 0.84 : 1 }]}>
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.title}>
            {nameIsPhone
              ? <PhoneText value={lead.name!} variant="heading" numberOfLines={2} />
              : <Text variant="heading" numberOfLines={2}>{lead.name || lead.ref}</Text>}
          </View>
          <Pill tone={stageTone(lead.stage)} label={stageLabel(lang, lead.stage)} />
        </View>
        {phone && !phoneRepeats ? <PhoneText testID={`lead-card-phone-${lead.ref}`} value={phoneVisibility === 'full' ? phone : `•••${phone.slice(-4)}`} format={phoneVisibility === 'full'} variant="heading" weight="regular" style={styles.phone} /> : null}
        {due ? <View style={styles.due}>
          <Icon name={lead.followUpKind === 'viewing' ? 'calendar' : 'phone'} color={overdue ? colors.danger : colors.primaryInk} size={16} />
          <Text variant="bodySm" weight="bold" style={[styles.dueText, { color: overdue ? colors.danger : colors.primaryInk }]}>{overdue ? `${t(lang, 'tabOverdue')} · ` : ''}{rowDate(lang, due)}</Text>
        </View> : null}
        <View style={styles.chips}>
          {lead.lastCallOutcome === 'no_answer' ? <Pill testID={`lead-card-noanswer-${lead.ref}`} tone="warn" label={t(lang, 'noAnswerMark')} /> : null}
          {lead.source ? <Text testID={`lead-attr-${lead.ref}`} variant="bodySm" style={{ color: colors.muted }} numberOfLines={1}>{sourceLabel(lead.source, lang)}</Text> : null}
          {lead.name && lead.name !== lead.ref ? <Text variant="caption" style={[styles.ref, { color: colors.muted }]}>{lead.ref}</Text> : null}
        </View>
        {showAssignee || (!solo && lead.assigneeTeamLeadName) ? (
          <View style={[styles.assignee, { borderTopColor: colors.border }]}>
            {lead.assignee ? <Avatar name={lead.assignee} uri={lead.assigneeAvatarUrl} size={40} ring={ring} hidden={hidesAvatar(lead.assigneeRole)} /> : null}
            <View style={styles.title}>
              {showAssignee ? <Text testID={`lead-assignee-${lead.ref}`} variant="bodySm" weight="bold" numberOfLines={1}>{lead.assigneeId && lead.assigneeId === meId ? t(lang, 'you') : lead.assignee ?? t(lang, 'unassigned')}</Text> : null}
              {lead.assigneeTeamLeadName && lead.assigneeTeamLeadName !== lead.assignee ? <Text testID={`lead-team-${lead.ref}`} variant="caption" numberOfLines={1} style={{ color: colors.muted }}>{`${t(lang, 'teamOf')} ${lead.assigneeTeamLeadName}`}</Text> : null}
            </View>
          </View>
        ) : null}
      </View>
      {selected === undefined ? <Chevron rtl={lang === 'ar'} color={colors.muted} /> : (
        <View style={[styles.check, { borderColor: selected ? colors.primary : colors.border }, selected && fills.action]}>
          {selected ? <Icon name="check" color={colors.onPrimary} size={14} /> : null}
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.card },
  content: { flex: 1, minWidth: 0, gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  title: { flex: 1, minWidth: 0 },
  phone: { alignSelf: 'flex-start' },
  assignee: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  ref: { marginStart: 'auto', fontVariant: ['tabular-nums'] },
  due: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dueText: { flex: 1, fontVariant: ['tabular-nums'] },
  check: { width: 22, height: 22, borderWidth: 1, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
});
