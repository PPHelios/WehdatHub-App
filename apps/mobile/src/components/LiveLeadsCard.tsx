import React, { useEffect, useRef, useState } from 'react';
import { PressableScale } from './PressableScale';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { ApiClientError, type Lang, type LiveLeadItem, type LiveLeads } from '@wehdathub/shared';
import { api } from '../api';
import { waitDuration } from '../dates';
import { errorText } from '../errors';
import { t } from '../i18n';
import { assignLead, distributeUnassigned, distributedMessage } from '../leadActions';
import { spacing, useTheme } from '../theme';
import { usage } from '../usage';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Card } from './Card';
import { waNumber } from './ContactRow';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { StatRow } from './StatRow';
import { toast } from './Toast';

const TICK_MS = 30_000;

// Old leads stay on the card, so the wait is said in hours or days, not thousands of minutes.
const waitedLine = (mins: number, lang: Lang) => {
  const unit = mins < 60 ? 1 : mins < 1440 ? 60 : 1440; // one unit only: whole hours, then whole days
  return t(lang, 'll_waiting').replace('{n}', waitDuration(Math.floor(mins / unit) * unit, lang));
};

/**
 * The home's live lead card (server services/liveLeads.js; the website's Today shows the same): new leads to contact with
 * the working time left before they move on, or, for owners and managers, leads waiting for a broker with the one to suggest.
 * A call alone is not contact: after Call the card asks whether they reached the lead.
 */
export function LiveLeadsCard({ live, lang, mineId, onAsk }: { live: LiveLeads | null | undefined; lang: Lang; mineId?: string; onAsk?: () => void }) {
  const { colors } = useTheme();
  const nav = useNavigation<any>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const queries = useQueryClient();
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // The bar moves between refreshes; the home query brings the server's figure again.
  const [elapsed, setElapsed] = useState(0);
  // After Call, the "Did you reach them?" question waits until the broker is back in the app, not over the dialer.
  const calledRef = useRef<LiveLeadItem | null>(null);
  const askRef = useRef<((it: LiveLeadItem) => void) | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && calledRef.current) { askRef.current?.(calledRef.current); calledRef.current = null; }
    });
    return () => sub?.remove?.();
  }, []);
  useEffect(() => {
    setElapsed(0);
    const timer = setInterval(() => setElapsed((s) => s + TICK_MS / 1000), TICK_MS);
    return () => clearInterval(timer);
  }, [live]);
  if (!live?.items?.length) return null;
  const refresh = () => { for (const key of ['today', 'inbox', 'lead']) queries.invalidateQueries({ queryKey: [key] }); };
  const run = async (key: string, work: () => Promise<unknown>, done?: string) => {
    if (busy) return false;
    setBusy(key);
    try {
      await work();
      if (done) toast(done);
      return true;
    } catch (e) {
      toast(e instanceof ApiClientError && e.status === 409 ? t(lang, 'll_alreadyTaken') : errorText(e, lang), true);
      return false;
    } finally {
      // Also after a failure: the card must drop a lead someone else got to first.
      refresh();
      setBusy(null);
    }
  };
  // The version the card showed: if someone changed the lead meanwhile, the server answers with a conflict instead of overwriting.
  const versionOf = async (it: LiveLeadItem) => it.version ?? (await api.lead(it.ref)).lead.version;
  const contacted = (it: LiveLeadItem, outcome?: 'no_answer') => run(`c-${it.ref}`, async () => {
    await api.leadContacted(it.ref, await versionOf(it), outcome);
  }, outcome ? t(lang, 'll_markedNoAnswer') : t(lang, 'll_markedContacted'));
  const noAnswer = async (it: LiveLeadItem) => {
    if (await contacted(it, 'no_answer')) nav.navigate('Lead', { ref: it.ref, schedule: 'call' });
  };
  const claim = (it: LiveLeadItem) => run(`t-${it.ref}`, async () => {
    await api.claimLead(it.ref, await versionOf(it));
  }, t(lang, 'll_taken'));
  const assign = (it: LiveLeadItem, broker: { id: string; name: string }) =>
    run(`a-${it.ref}`, () => assignLead(queries, it.ref, broker.id, it.version), t(lang, 'll_assignedTo').replace('{name}', broker.name));
  const others = (it: LiveLeadItem) => (live.choices ?? []).filter((b) => b.id !== it.broker?.id);
  const chooseBroker = (it: LiveLeadItem) => setAsk({
    title: t(lang, 'll_chooseBroker'),
    actions: others(it).map((b) => ({ label: `${b.name} · ${t(lang, 'll_open').replace('{n}', String(b.openLeads))}`, onPress: () => { void assign(it, b); }, testID: `live-choose-${b.id}` })),
  });
  // Nothing moves until the manager has seen who gets how many.
  const distribute = async () => {
    if (busy) return;
    setBusy('distribute');
    try {
      const preview = await api.previewDistribution();
      if (!preview.total) { toast(t(lang, 'distributedNone')); refresh(); return; }
      setAsk({
        title: t(lang, 'll_distributeTitle').replace('{n}', String(preview.total)),
        body: preview.recipients.map((r) => `${r.name}: ${r.count}`).join('\n'),
        actions: [{ label: t(lang, 'll_distribute'), variant: 'primary', testID: 'live-distribute-confirm',
          onPress: () => { void run('distribute', async () => { const said = distributedMessage(await distributeUnassigned(queries), lang); if (said.failed) toast(said.text, true); else toast(said.text); }); } }],
      });
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setBusy(null);
    }
  };
  const askReached = (it: LiveLeadItem) => setAsk({
    title: t(lang, 'll_reached').replace('{name}', it.name),
    actions: [
      { label: t(lang, 'll_yesReached'), onPress: () => { void contacted(it); }, variant: 'primary', testID: 'live-reached-yes' },
      { label: t(lang, 'll_noAnswer'), onPress: () => { void noAnswer(it); }, testID: 'live-reached-no' },
    ],
  });
  askRef.current = askReached;
  const call = (it: LiveLeadItem) => {
    if (!it.phone) return;
    usage('call_tap', true, undefined, { kind: 'lead' });
    calledRef.current = it;
    Linking.openURL(`tel:+${waNumber(it.phone)}`).catch(() => { calledRef.current = null; askReached(it); });
  };
  const timerLine = (it: LiveLeadItem) => {
    const waited = it.waitingMinutes + Math.floor(elapsed / 60);
    if (live.kind === 'assign' || !it.timer) {
      return <Text testID={`live-wait-${it.ref}`} variant="bodySm" style={{ color: colors.warnInk }}>{waitedLine(waited, lang)}</Text>;
    }
    if (!it.timer.running) return <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'll_startsAt').replace('{time}', it.timer.startsAt ?? '')}</Text>;
    const left = Math.max(0, it.timer.secondsLeft - elapsed);
    const share = it.timer.totalSeconds ? left / it.timer.totalSeconds : 0;
    const color = share <= 0.1 ? colors.badInk : share <= 0.5 ? colors.warnInk : colors.primary;
    const minutes = Math.ceil(left / 60);
    return <StatRow testID={`live-timer-${it.ref}`} color={color} pct={share * 100} value=""
      label={minutes > 0 ? t(lang, 'll_movesIn').replace('{n}', String(minutes)) : t(lang, 'll_movingNow')} />;
  };
  const moreLabel = lang === 'ar' ? 'المزيد' : 'More';
  const whatsapp = (it: LiveLeadItem) => {
    usage('whatsapp_tap', true, undefined, { kind: 'lead' });
    return Linking.openURL(`https://wa.me/${waNumber(it.phone ?? '')}`).catch(() => undefined);
  };
  const showActions = (it: LiveLeadItem) => {
    const actions: ChoiceAsk['actions'] = [];
    if (live.kind === 'assign' && it.phone) {
      actions.push(
        { label: t(lang, 'call'), testID: `live-call-${it.ref}`, onPress: () => call(it) },
        { label: t(lang, 'ag_whatsapp'), testID: `live-wa-${it.ref}`, onPress: () => whatsapp(it) },
      );
    }
    if (it.phone) actions.push({ label: t(lang, 'll_noAnswer'), testID: `live-noanswer-${it.ref}`, onPress: () => { void noAnswer(it); } });
    if (live.kind !== 'assign') {
      if (it.phone) actions.push({ label: t(lang, 'll_contacted'), testID: `live-contacted-${it.ref}`, onPress: () => { void contacted(it); } });
      if (others(it).length || (it.broker && !it.broker.me)) {
        actions.push({ label: t(lang, 'll_reassign'), testID: `live-reassign-${it.ref}`, onPress: () => {
          if (others(it).length) chooseBroker(it);
          else nav.navigate('Lead', { ref: it.ref });
        } });
      }
      if (it.broker && !it.broker.me) actions.push({ label: t(lang, 'll_takeIt'), testID: `live-take-${it.ref}`, onPress: () => { void claim(it); } });
    }
    if (onAsk) actions.push({ label: lang === 'ar' ? 'اعرض تقرير الليدز اللي لسه متوزعتش' : 'View unassigned leads report', testID: 'live-ask', onPress: onAsk });
    if (actions.length) setAsk({ title: moreLabel, body: it.name, actions });
  };
  const title = live.kind === 'assign' ? t(lang, 'll_waitingBroker') : t(lang, 'll_toContact');
  return (
    <Card testID="live-leads" style={styles.card}>
      <View style={styles.head}>
        <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.title, { color: colors.text }]}>{title} · {live.total}</Text>
        {live.kind === 'assign' && live.total >= 2 ? <Button home testID="live-distribute" size="sm" variant="quiet" label={t(lang, 'll_distribute')}
          loading={busy === 'distribute'} onPress={() => { void distribute(); }} /> : null}
      </View>
      {(open ? live.items : live.items.slice(0, 1)).map((it) => (
        <View key={it.ref} testID={`live-lead-${it.ref}`} style={[styles.row, { borderColor: colors.border }]}>
          <PressableScale soft accessibilityRole="button" onPress={() => nav.navigate('Lead', { ref: it.ref })}>
            <Text weight="bold" style={{ color: colors.text }}>{it.name}{it.broker && !it.broker.me ? ` · ${it.broker.name}` : ''}</Text>
            <Text variant="bodySm" style={{ color: colors.muted }}>{[it.source, it.want].filter(Boolean).join(' · ') || t(lang, 'll_newLead')}</Text>
          </PressableScale>
          {timerLine(it)}
          {live.kind === 'assign' ? (
            live.suggested ? <Button home testID={`live-assign-${it.ref}`} size="sm" label={t(lang, 'll_assignTo').replace('{name}', live.suggested.name)}
              loading={busy === `a-${it.ref}`} onPress={() => { if (live.suggested) void assign(it, live.suggested); }} />
              : live.choices?.length ? <Button home size="sm" label={t(lang, 'll_chooseBroker')} onPress={() => chooseBroker(it)} />
                : <Button home testID={`live-take-${it.ref}`} size="sm" label={t(lang, 'll_takeIt')} onPress={() => claim(it)} />
          ) : it.phone ? <Button home testID={`live-call-${it.ref}`} size="sm" icon="phone" label={t(lang, 'call')} onPress={() => call(it)} />
            : <Button home testID={`live-contacted-${it.ref}`} size="sm" label={t(lang, 'll_contacted')} onPress={() => contacted(it)} />}
          <View style={styles.actions}>
            {live.kind === 'assign' ? <>
              {live.choices?.length && live.suggested ? <View style={styles.grow}>
                <Button home testID={`live-choose-${it.ref}`} size="sm" variant="secondary" label={t(lang, 'll_chooseBroker')} onPress={() => chooseBroker(it)} />
              </View> : null}
              {live.suggested || live.choices?.length ? <View style={styles.grow}>
                <Button home testID={`live-take-${it.ref}`} size="sm" variant="secondary" label={t(lang, 'll_takeIt')} loading={busy === `t-${it.ref}`} onPress={() => claim(it)} />
              </View> : null}
            </> : it.phone ? <View style={styles.grow}>
              <Button home testID={`live-wa-${it.ref}`} size="sm" variant="secondary" icon="chat" label={t(lang, 'ag_whatsapp')} onPress={() => whatsapp(it)} />
            </View> : null}
            {it.phone || onAsk || (live.kind !== 'assign' && (others(it).length > 0 || (it.broker && !it.broker.me))) ? (
              <Button home testID={`live-actions-${it.ref}`} size="sm" variant="quiet"
                loading={busy === `c-${it.ref}` || (live.kind !== 'assign' && (busy === `a-${it.ref}` || busy === `t-${it.ref}`))}
                label={moreLabel} onPress={() => showActions(it)} />
            ) : null}
          </View>
        </View>
      ))}
      {live.items.length > 1 ? <Button home testID="live-toggle" size="sm" variant="quiet" expanded={open}
        label={open ? (lang === 'ar' ? 'عرض أقل' : 'Show less')
          : lang === 'ar' ? `عرض ليدز تانية (${live.items.length - 1})` : `Show more leads (${live.items.length - 1})`}
        onPress={() => setOpen((v) => !v)} /> : null}
      {live.more && (open || live.items.length < 2) ? <Button home testID="live-more" size="sm" variant="quiet" label={t(lang, 'homeSeeAllN').replace('{n}', String(live.total))}
        onPress={() => nav.navigate('LeadsList', live.kind === 'assign' ? { queue: 'unassigned' } : { queue: 'uncontacted', ...(mineId ? { broker: mineId } : {}) })} /> : null}
      {/* an action may open a follow-on sheet (Reassign): close only the one on screen */}
      <ChoiceSheet home ask={ask} onClose={() => setAsk((cur) => (cur === ask ? null : cur))} cancelLabel={t(lang, 'cancel')} testID="live-sheet" />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  row: { gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  title: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  grow: { flexGrow: 1, flexBasis: 98 },
});
