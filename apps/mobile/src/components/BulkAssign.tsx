import React, { useState } from 'react';
import { timed } from '../usage';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useQuery } from '@tanstack/react-query';
import type { ApiLead } from '@wehdathub/shared';
import { api } from '../api';
import { teamOptions } from '../queries';
import { currentLang } from '../auth';
import { Button } from './Button';
import { errorText } from '../errors';
import { t } from '../i18n';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { sx } from '../sharedStyles';
import { useRights } from '../rights';

/** Pick a team member and hand every selected lead to them, one by one (each carries its own version). A team lead can also send them back to the managers (null). */
export function BulkAssign({ leads, onDone, onCancel, onPartial }: { leads: ApiLead[]; onDone: () => void; onCancel: () => void; onPartial?: (failedRefs: string[]) => void }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const rights = useRights();
  const team = useQuery(teamOptions());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const running = React.useRef(false);
  const run = async (brokerId: string | null) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage(null);
    const failedRefs: string[] = [];
    let lastError: unknown = null;
    for (const l of leads) {
      if (l.assigneeId === brokerId) continue; // already with that person
      try {
        await timed('lead_assign', () => api.assignLead(l.ref, l.version, brokerId), { kind: 'bulk' });
      } catch (e) {
        failedRefs.push(l.ref);
        lastError = e;
      }
    }
    setBusy(false);
    running.current = false;
    if (!failedRefs.length) return onDone();
    // The ones that moved are no longer in the selection and the list refreshes; only the failed ones stay.
    onPartial?.(failedRefs);
    setMessage(`${t(lang, 'assignFailedN')} ${failedRefs.length}/${leads.length} · ${errorText(lastError, lang)}`);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.back}>
        <View style={[styles.box, { backgroundColor: colors.card }]}>
          <Text style={[styles.title, { color: colors.text }]}>{t(lang, 'assignTo')} ({leads.length})</Text>
          {team.isPending ? <ActivityIndicator color={colors.spinner} /> : null}
          {team.isError ? <><Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(team.error, lang)}</Text><Button variant="secondary" size="sm" label={t(lang, 'retry')} onPress={() => team.refetch()} /></> : null}
          <ScrollView style={styles.list}>
            {(team.data?.items ?? []).map((m) => (
              <Pressable key={m.id} testID={`assign-${m.id}`} accessibilityRole="button" disabled={busy || m.away} onPress={() => run(m.id)} style={[styles.row, { borderColor: colors.border, opacity: m.away ? 0.5 : 1 }]}>
                <Text style={[{ color: colors.text }, sx.fontWeight600]}>{m.name}{m.me ? ` (${t(lang, 'me')})` : ''}</Text>
                <Text style={{ color: colors.muted }}>{m.away ? t(lang, 'awayShort') : `${m.open}`}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {rights.teamLead ? <Pressable testID="assign-manager" accessibilityRole="button" disabled={busy} onPress={() => run(null)} style={[styles.row, { borderColor: colors.border }]}>
            <Text style={[{ color: colors.text }, sx.fontWeight600]}>{t(lang, 'sendToManager')}</Text>
          </Pressable> : null}
          {message ?<Text testID="assign-message" style={{ color: colors.danger }}>{message}</Text> : null}
          <Button variant="secondary" label={t(lang, 'cancel')} onPress={onCancel} disabled={busy} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.53)', justifyContent: 'center', padding: spacing.lg },
  box: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, maxHeight: '80%' },
  title: { fontSize: typeScale.heading.fontSize, fontWeight: '700' },
  list: { flexGrow: 0 },
  row: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, paddingVertical: spacing.md },
});
