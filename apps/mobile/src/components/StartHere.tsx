import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { ApiClientError, type Lang, type StartItem, type StartList } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { usage } from '../usage';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { HomeRow } from './HomeRow';
import type { IconName } from './Icon';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { toast } from './Toast';

const FIRST = 5;
const ICON: Record<string, IconName> = { late_call: 'bell', late_showing: 'calendar', new: 'leads', hot: 'pulse', showing: 'calendar', call: 'phone', matches: 'units', broker: 'team', review: 'check', unit: 'units' };

/**
 * "Start here" on Home: who needs this person now, in the server's order (services/dailyList.js; the website draws the same
 * rows), each with its reason and one button. A finished row leaves the list and the toast offers Undo.
 */
export function StartHere({ start, lang }: { start: StartList; lang: Lang }) {
  const { colors } = useTheme();
  const nav = useNavigation<any>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const queries = useQueryClient();
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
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
  const more = (it: StartItem) => setAsk({
    title: it.name, body: it.reason,
    actions: [
      ...(it.done ? outcomes(it) : []),
      ...(it.phone ? [{ label: t(lang, 'ag_whatsapp'), testID: 'start-whatsapp', onPress: () => whatsapp(it) }] : []),
    ],
  });
  const openRow = (it: StartItem) => {
    if (it.kind === 'broker') nav.navigate('LeadsList', { tab: 'overdue_calls', broker: it.broker, label: it.name });
    else if (it.kind === 'review') nav.navigate('ReviewList');
    else if (it.kind === 'unit') nav.navigate('Unit', { code: it.code });
    else openLead(it);
  };

  if (!start.items.length) return null;
  const shown = open ? start.items : start.items.slice(0, FIRST);
  return (
    <View testID="start-here" style={styles.list}>
      <Text accessibilityRole="header" variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, start.kind === 'brokers' ? 'start_brokers' : 'start_title')}</Text>
      {shown.map((it) => (
        <HomeRow key={it.id} testID={`start-${it.id}`} icon={ICON[it.kind] ?? 'leads'} urgent={it.tone === 'bad'} title={it.name} detail={it.reason} onPress={() => openRow(it)}>
          <View style={styles.actions}>
            <View style={styles.grow}>
              <Button home testID={`start-go-${it.id}`} size="sm" icon={it.action === 'call' ? 'phone' : undefined} label={it.actionLabel}
                loading={busy === it.id} onPress={() => (it.action === 'call' ? call(it) : openRow(it))} />
            </View>
            {it.done || it.phone ? <Button home testID={`start-more-${it.id}`} size="sm" variant="quiet" label={t(lang, 'start_more')} onPress={() => more(it)} /> : null}
          </View>
        </HomeRow>
      ))}
      {start.items.length > FIRST ? <Button home testID="start-toggle" size="sm" variant="quiet" expanded={open}
        label={open ? t(lang, 'sh_showLess') : t(lang, 'll_more').replace('{n}', String(start.items.length - FIRST))} onPress={() => setOpen((v) => !v)} /> : null}
      <ChoiceSheet home ask={ask} onClose={() => setAsk((cur) => (cur === ask ? null : cur))} cancelLabel={t(lang, 'cancel')} testID="start-sheet" />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  grow: { flexGrow: 1, flexBasis: 0, minWidth: 96 },
});
