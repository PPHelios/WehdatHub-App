import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Animated from 'react-native-reanimated';
import { useQueryClient } from '@tanstack/react-query';
import { ApiClientError, type Lang, type StartItem, type StartList } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { DURATION, exit, layout } from '../motion';
import { spacing, useTheme } from '../theme';
import { usage } from '../usage';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Expandable } from './Expandable';
import { HomeRow } from './HomeRow';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { toast } from './Toast';

/**
 * "Start here" on Home: who needs this person now, in the server's order (services/dailyList.js; the website draws the same
 * rows): a summary line and up to five numbered rows, each with its reason and one button; a row opens for the rest. A finished row leaves the list and the toast offers Undo.
 */
export function StartHere({ start, lang, onOpened }: {
  start: StartList; lang: Lang;
  /** The row that has just opened, for the page to scroll clear of the search box floating over it. */
  onOpened?: (row: React.ComponentRef<typeof View>) => void;
}) {
  const { colors } = useTheme();
  const nav = useNavigation<any>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const queries = useQueryClient();
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const rows = useRef<Record<string, React.ComponentRef<typeof View> | null>>({});
  useEffect(() => {
    if (!open || !onOpened) return undefined;
    const timer = setTimeout(() => { const row = rows.current[open]; if (row) onOpened(row); }, DURATION.base);
    return () => clearTimeout(timer);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- once per opening
  // After Call, the question waits until the person is back in the app, not over the dialer.
  const called = useRef<StartItem | null>(null);
  const askRef = useRef<(it: StartItem) => void>(() => undefined);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const it = called.current;
      if (state === 'active' && it) { called.current = null; askRef.current(it); }
    });
    return () => sub?.remove?.();
  }, []);

  const refresh = () => { for (const key of ['today', 'inbox', 'lead']) queries.invalidateQueries({ queryKey: [key] }); };
  const openLead = (it: StartItem, schedule?: 'call') => nav.navigate('Lead', { ref: it.ref, ...(schedule ? { schedule } : {}) });
  const undo = async (ref: string, eventId: string) => {
    try { await api.undoLeadAction(ref, eventId); } catch (e) { toast(errorText(e, lang), true); }
    refresh();
  };
  const save = async (it: StartItem, outcome?: 'no_answer') => {
    if (busy || !it.ref) return false;
    const ref = it.ref;
    setBusy(it.id);
    try {
      const saved = it.done === 'follow_up' && !outcome
        ? await api.completeLeadFollowUp(ref, it.version ?? 0)
        : await api.leadContacted(ref, it.version ?? 0, outcome);
      const eventId = saved.undoEventId;
      toast(t(lang, outcome ? 'll_markedNoAnswer' : it.done === 'follow_up' ? 'start_saved' : 'll_markedContacted'), false,
        eventId ? { label: t(lang, 'start_undo'), onPress: () => { void undo(ref, eventId); } } : undefined);
      return true;
    } catch (e) {
      toast(e instanceof ApiClientError && e.status === 409 ? t(lang, 'll_alreadyTaken') : errorText(e, lang), true);
      return false;
    } finally {
      refresh();
      setBusy(null);
    }
  };
  const noAnswer = async (it: StartItem) => { if (await save(it, 'no_answer')) openLead(it, 'call'); };
  const outcomes = (it: StartItem): ChoiceAsk['actions'] => [
    { label: t(lang, it.done === 'follow_up' ? 'start_done' : 'll_yesReached'), variant: 'primary', testID: 'start-done', onPress: () => { void save(it); } },
    { label: t(lang, 'll_noAnswer'), testID: 'start-noanswer', onPress: () => { void noAnswer(it); } },
  ];
  askRef.current = (it) => setAsk({ title: t(lang, 'll_reached').replace('{name}', it.name), actions: outcomes(it) });
  const call = (it: StartItem) => {
    usage('call_tap', true, undefined, { kind: 'lead' });
    if (it.done) called.current = it;
    Linking.openURL(`tel:+${it.phone}`).catch(() => { called.current = null; if (it.done) askRef.current(it); });
  };
  const whatsapp = (it: StartItem) => {
    usage('whatsapp_tap', true, undefined, { kind: 'lead' });
    return Linking.openURL(`https://wa.me/${it.phone}`).catch(() => undefined);
  };
  const openRow = (it: StartItem) => {
    if (it.kind === 'broker') nav.navigate('LeadsList', { tab: 'overdue_calls', broker: it.broker, label: it.name });
    else if (it.kind === 'review') nav.navigate('ReviewList');
    else if (it.kind === 'unit') nav.navigate('Unit', { code: it.code });
    else openLead(it);
  };

  const act = (it: StartItem) => (it.action === 'call' ? call(it) : openRow(it));
  if (!start.items.length) return null;
  return (
    <View testID="start-here" style={styles.list}>
      <Text accessibilityRole="header" variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, start.kind === 'brokers' ? 'start_brokers' : 'start_title')}</Text>
      {start.summary ? <Text testID="start-summary" variant="bodySm" style={{ color: colors.muted }}>{start.summary}</Text> : null}
      {start.items.map((it, i) => {
        const opened = open === it.id;
        return (
          <Animated.View key={it.id} layout={layout} exiting={exit}>
          <View collapsable={false} ref={(row) => { rows.current[it.id] = row; }}>
          <HomeRow testID={`start-${it.id}`} number={i + 1} urgent={it.tone === 'bad'} title={it.name} detail={it.reason}
            expanded={it.ref ? opened : undefined} onPress={() => (it.ref ? setOpen(opened ? null : it.id) : openRow(it))}>
            <Button home testID={`start-go-${it.id}`} size="sm" icon={it.action === 'call' ? 'phone' : undefined} label={it.actionLabel} loading={busy === it.id} onPress={() => act(it)} />
            {it.ref ? <Expandable open={opened}><View style={styles.more}>
              {it.details?.map((line) => <Text key={line} variant="bodySm" style={{ color: colors.muted }}>{line}</Text>)}
              <View style={styles.actions}>
                {it.done ? outcomes(it).map((o) => <Button key={o.testID} home testID={o.testID} size="sm" variant="secondary" label={o.label} disabled={busy !== null} onPress={o.onPress} />) : null}
                {it.phone ? <Button home testID="start-whatsapp" size="sm" variant="secondary" icon="chat" label={t(lang, 'ag_whatsapp')} onPress={() => whatsapp(it)} /> : null}
                {it.done !== null ? <Button home testID="start-followup" size="sm" variant="secondary" label={t(lang, 'start_followUp')} onPress={() => openLead(it, 'call')} /> : null}
                <Button home testID="start-open" size="sm" variant="quiet" label={t(lang, 'start_open')} onPress={() => openRow(it)} />
              </View>
            </View></Expandable> : null}
          </HomeRow>
          </View>
          </Animated.View>
        );
      })}
      <ChoiceSheet home ask={ask} onClose={() => setAsk((cur) => (cur === ask ? null : cur))} cancelLabel={t(lang, 'cancel')} testID="start-sheet" />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  more: { gap: spacing.sm, paddingTop: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
