import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, type Lang, type SearchHomePriority } from '@wehdathub/shared';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { errorText } from '../errors';
import { failed, sent } from '../haptics';
import { t } from '../i18n';
import { distributeUnassigned, distributedMessage, assignLead, nudgeLead, nudgeOverdueBrokers } from '../leadActions';
import { configOptions } from '../queries';
import { reminderLine } from '../reminderLine';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { toast } from './Toast';

/** Priority ids that are about one lead waiting on someone; only these get inline nudge / assign. */
const LEAD_IDS = new Set(['unassigned', 'waiting-over-1h', 'uncontacted-old', 'overdue', 'stuck-leads']);

/** Whether the row below would hold a button, so an empty menu is never offered. */
export function hasLeadActions(p: SearchHomePriority): boolean {
  if (!p.lead?.ref || !LEAD_IDS.has(p.id)) return false;
  if (p.id === 'unassigned') return Boolean(p.canAssign && (p.count > 1 || (p.count === 1 && p.lead.recommendedBroker)));
  return Boolean(p.canNudge && ((p.id === 'overdue' && p.count > 1) || p.lead.assigneeId));
}

/** Nudge and assign on a Home decision card, only when the server says this person may (canNudge / canAssign). */
export function HomeLeadActions({ p, lang, stacked = false }: { p: SearchHomePriority; lang: Lang; stacked?: boolean }) {
  const { colors } = useTheme();
  const queries = useQueryClient();
  // The server says how many leads one distribute press moves; no number yet means no button yet.
  const batch = useQuery(configOptions).data?.distributeBatch;
  const [nudged, setNudged] = useState(false);
  const [distributed, setDistributed] = useState(false);
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  // The pressed button spins; the others only wait.
  const [busy, setBusy] = useState<string | null>(null);
  const running = React.useRef(false);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const lead = p.lead;
  if (!lead?.ref || !LEAD_IDS.has(p.id) || (!p.canNudge && !p.canAssign)) return null;
  const rec = p.id === 'unassigned' ? lead.recommendedBroker : null;
  const isUnassigned = p.id === 'unassigned';
  const isOverdue = p.id === 'overdue';
  const assignee = p.byBroker?.find((b) => b.id === lead.assigneeId)?.name;
  const reminded = reminderLine(lead.lastAutoReminderAt, lang);

  // The lead's own work changed: Home and the inbox show it at once.
  const refreshWork = () => { for (const key of ['today', 'inbox']) queries.invalidateQueries({ queryKey: [key] }); };
  const run = async (key: string, job: () => Promise<void>, done: () => void) => {
    if (busy || running.current) return;
    running.current = true;
    setBusy(key);
    try {
      await job();
      done();
      sent();
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 429) {
        done();
        toast(t(lang, 'ac_alreadyNudged'));
      } else {
        failed();
        toast(e instanceof ApiClientError && e.status === 409 ? t(lang, 'ac_conflict') : errorText(e, lang), true);
      }
    } finally {
      setBusy(null);
      running.current = false;
    }
  };

  return (
    <View style={stacked ? styles.column : styles.row}>
      {isUnassigned && p.canAssign && p.count > 1 && !distributed && batch !== undefined ? (
        <Button home size="sm" testID={`${p.id}-distribute`} disabled={busy !== null} loading={busy === 'distribute'} label={t(lang, 'distributeAll')}
          onPress={() => setAsk({ title: t(lang, 'distributeAll'), body: t(lang, 'distributeConfirmBody').replace('{n}', String(Math.min(p.count, batch ?? 0))), actions: [{ label: t(lang, 'distributeAll'), variant: 'primary', testID: `${p.id}-distribute-confirm`, onPress: () => { run('distribute', async () => { const r = await distributeUnassigned(queries); const said = distributedMessage(r, lang); if (said.failed) toast(said.text, true); else toast(said.text); }, () => { setDistributed(true); refreshWork(); }); } }] })} />
      ) : null}
      {isUnassigned && p.canAssign && p.count === 1 && rec && !assignedTo ? (
        <Button home size="sm" testID={`${p.id}-assign`} disabled={busy !== null} loading={busy === 'assign'} label={t(lang, 'll_assignTo').replace('{name}', rec.name)}
          onPress={() => { run('assign', () => assignLead(queries, lead.ref, rec.id, lead.version), () => { setAssignedTo(rec.name); toast(t(lang, 'll_assignedTo').replace('{name}', rec.name)); refreshWork(); }); }} />
      ) : null}
      {stacked && p.canNudge && lead.assigneeId && !(isOverdue && p.count > 1) ? (
        <Text variant="bodySm" style={{ color: colors.muted }}>{[assignee, lead.ref].filter(Boolean).join(' · ')}</Text>
      ) : null}
      {isOverdue && p.canNudge && p.count > 1 ? (
        <Button home size="sm" variant="primary" testID={`${p.id}-nudge-all`} disabled={busy !== null || nudged} loading={busy === 'nudge-all'} label={t(lang, nudged ? 'ac_nudged' : 'nudgeAll')}
          onPress={() => setAsk({ title: t(lang, 'nudgeAll'), body: t(lang, 'nudgeConfirmBody'), actions: [{ label: t(lang, 'nudgeAll'), variant: 'primary', testID: `${p.id}-nudge-all-confirm`, onPress: () => { run('nudge-all', async () => { const r = await nudgeOverdueBrokers(); toast(t(lang, 'nudgedAllSkipped').replace('{n}', String(r.nudged)).replace('{s}', String(r.skipped)) + (r.capped ? ` ${t(lang, 'nudgeCapped')}` : '')); }, () => { setNudged(true); refreshWork(); }); } }] })} />
      ) : p.canNudge && lead.assigneeId ? (
        <Button home size="sm" variant="primary" testID={`${p.id}-nudge`} disabled={busy !== null || nudged} loading={busy === 'nudge'} label={t(lang, nudged ? 'ac_nudged' : 'ac_askUpdate')}
          onPress={() => { run('nudge', () => nudgeLead(lead.ref), () => { setNudged(true); toast(t(lang, 'ac_nudgeSent')); refreshWork(); }); }} />
      ) : null}
      {p.canNudge && lead.assigneeId && reminded ? <Text testID={`${p.id}-auto`} variant="caption" style={{ color: colors.muted }}>{reminded}</Text> : null}
      <ChoiceSheet home ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID={`${p.id}-bulk-confirm`} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  column: { gap: spacing.sm },
});
