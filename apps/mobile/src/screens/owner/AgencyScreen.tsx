import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, SIGNUP_SOURCES, parseMoney, type Lang, type OwnerAgencyInsight, type OwnerExtend, type OwnerPlanChange, type SignupSource } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { AppText as Text } from '../../components/AppText';
import { BusySwitch } from '../../components/BusySwitch';
import { Button } from '../../components/Button';
import { Chips } from '../../components/Chips';
import { useConfirmAction } from '../../components/ConfirmAction';
import { waNumber } from '../../components/ContactRow';
import { Field } from '../../components/Field';
import { MoneyRow } from '../../components/MoneyParts';
import { SectionCard, StatusLine } from '../../components/SectionCard';
import { Sheet } from '../../components/Sheet';
import { Tag } from '../../components/Tag';
import { toast } from '../../components/Toast';
import { dayText } from '../../dates';
import { errorText } from '../../errors';
import { t } from '../../i18n';
import { DURATION } from '../../motion';
import type { RootStackParams } from '../../navigation';
import { PAID_PLANS, counted, egp, num, planName, reasonText } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { useTheme } from '../../theme';
import { AgencyExtras } from './extras';
import { AskSheet, HealthPill, LinkRow, Muted, OwnerPage, PendingPayments, ProblemCard, TrendLine, ownerOnly, ownerStyles, paymentWhat, refreshPlatform, shortDay } from './parts';

const cairoDay = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Africa/Cairo' });
const MONTHS = [1, 3, 6, 12] as const;
type Term = 'keep' | 'pilot' | `${(typeof MONTHS)[number]}`;

/** Picks a plan and how long it runs. Nothing is sent here: the choice goes on to the confirmation. */
function PlanSheet({ a, lang, visible, onClose, onReview }: { a: OwnerAgencyInsight; lang: Lang; visible: boolean; onClose: () => void; onReview: (change: OwnerPlanChange, words: string) => void }) {
  const { colors } = useTheme();
  const paid = a.source === 'paid';
  const [plan, setPlan] = useState<string>((PAID_PLANS as readonly string[]).includes(a.plan) ? a.plan : '');
  // A paying agency keeps its end day unless the owner says otherwise: a change of plan must not shorten what was paid for.
  const [term, setTerm] = useState<Term | ''>(paid ? 'keep' : '');
  const monthWords = (m: number) => (m === 1 ? odt(lang, 'months1') : m === 12 ? odt(lang, 'months12') : odt(lang, 'monthsN', { n: m }));
  const terms: { value: Term; label: string }[] = [
    ...(paid ? [{ value: 'keep' as const, label: a.until ? odt(lang, 'keepUntil', { d: dayText(lang, a.until) }) : odt(lang, 'noUntil') }] : []),
    ...MONTHS.map((m) => ({ value: `${m}` as const, label: monthWords(m) })),
    { value: 'pilot', label: odt(lang, 'pilot') },
  ];
  const review = () => {
    if (!plan || !term) return;
    const change: OwnerPlanChange = term === 'pilot' ? { plan, pilot: true } : term !== 'keep' ? { plan, months: Number(term) }
      : a.until ? { plan, until: cairoDay.format(new Date(a.until)) } : { plan, months: 0 }; // 0 months: no end day, as it is now
    onReview(change, terms.find((x) => x.value === term)?.label ?? '');
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={odt(lang, 'changePlan')} testID="plan-sheet">
      <Text variant="bodySm" weight="bold" style={{ color: colors.muted }}>{odt(lang, 'planPick')}</Text>
      <Chips<string> value={plan} onChange={setPlan} options={PAID_PLANS.map((p) => ({ value: p, label: planName(lang, p) }))} />
      <Text variant="bodySm" weight="bold" style={{ color: colors.muted }}>{odt(lang, 'planFor')}</Text>
      <Chips<Term> value={term} onChange={setTerm} options={terms} />
      <Button testID="plan-review" label={odt(lang, 'review')} disabled={!plan || !term} onPress={review} />
      <Button testID="plan-cancel" variant="quiet" label={t(lang, 'cancel')} onPress={onClose} />
    </Sheet>
  );
}

/** How many months to add, and the money received or a gift. Nothing is sent here: the choice goes on to the confirmation. */
function ExtendSheet({ lang, visible, onClose, onReview }: { lang: Lang; visible: boolean; onClose: () => void; onReview: (body: OwnerExtend) => void }) {
  const [months, setMonths] = useState('');
  const [kind, setKind] = useState<'paid' | 'gift'>('paid');
  const [amount, setAmount] = useState('');
  const review = () => {
    const m = parseMoney(months);
    const egpIn = parseMoney(amount);
    if (m === null || !Number.isInteger(m) || m < 1 || m > 36) { toast(odt(lang, 'extendMonthsBad'), true); return; }
    if (kind === 'gift') { onReview({ months: m, gift: true }); return; }
    if (egpIn === null || !Number.isInteger(egpIn) || egpIn < 1) { toast(odt(lang, 'extendAmountBad'), true); return; }
    onReview({ months: m, amount: egpIn });
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={odt(lang, 'extend')} testID="extend-sheet">
      <Muted>{odt(lang, 'extendHint')}</Muted>
      <Field testID="extend-months" label={odt(lang, 'extendMonths')} value={months} onChangeText={setMonths} keyboardType="numeric" required />
      <Chips<'paid' | 'gift'> value={kind} onChange={setKind} options={[{ value: 'paid', label: odt(lang, 'extendPaid') }, { value: 'gift', label: odt(lang, 'extendGift') }]} />
      {kind === 'paid' ? <Field testID="extend-amount" label={odt(lang, 'extendAmount')} value={amount} onChangeText={setAmount} keyboardType="numeric" required /> : null}
      <Button testID="extend-review" label={odt(lang, 'extendReview')} onPress={review} />
      <Button testID="extend-cancel" variant="quiet" label={t(lang, 'cancel')} onPress={onClose} />
    </Sheet>
  );
}

/** One agency for the owner of the app: is it well, why not, its money, its use, its people, and what can be done about it. */
export const OwnerAgencyScreen = ownerOnly(function OwnerAgency() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const { id } = useRoute<RouteProp<RootStackParams, 'OwnerAgency'>>().params;
  const { confirm, sheet } = useConfirmAction();
  const [planOpen, setPlanOpen] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [asking, setAsking] = useState<'credits' | 'seats' | null>(null);
  const q = useQuery({ queryKey: ['platform', 'agency', id], queryFn: ({ signal }) => api.platformAgencyInsight(id, signal) });
  const after = () => refreshPlatform(qc, 'agency');
  /** A small change that can be undone on the spot: no questions, just the result. */
  const save = async (work: () => Promise<unknown>) => {
    try { await work(); toast(odt(lang, 'saved')); await after(); } catch (e) { toast(errorText(e, lang), true); }
  };
  const suspend = (a: OwnerAgencyInsight) => confirm({
    title: odt(lang, 'suspendAsk', { a: a.name }), body: odt(lang, 'suspendBody'), label: odt(lang, 'suspend'), danger: true, identity: true, done: odt(lang, 'suspendDone'),
    run: async () => { await api.platformAgency(id, 'suspend'); await after(); },
  });
  const give = (a: OwnerAgencyInsight, what: 'credits' | 'seats', n: number) => confirm({
    title: odt(lang, what === 'credits' ? 'giveCredits' : 'addSeats'), body: `${a.name}: ${num(n)}`, label: odt(lang, what === 'credits' ? 'giveCredits' : 'addSeats'), identity: true,
    run: async () => {
      if (what === 'credits') { await api.platformGrantCredits(id, n); await after(); return odt(lang, 'creditsDone'); }
      const r = await api.platformAddSeats(id, n); await after(); return odt(lang, 'seatsDone', { n: egp(lang, r.amountEgp) });
    },
  });
  const resume = (a: OwnerAgencyInsight) => confirm({
    title: odt(lang, 'resumeAsk', { a: a.name }), body: odt(lang, 'resumeBody'), label: odt(lang, 'resume'), done: odt(lang, 'resumeDone'),
    run: async () => { await api.platformAgency(id, 'resume'); await after(); },
  });
  const changePlan = (a: OwnerAgencyInsight, change: OwnerPlanChange, words: string) => {
    setPlanOpen(false);
    // iPhone shows one sheet at a time: the question opens once the plan sheet is gone.
    setTimeout(() => confirm({
      title: odt(lang, 'planAsk', { a: a.name }), body: odt(lang, 'planBody', { p: planName(lang, change.plan), d: words }), label: odt(lang, 'changePlan'), identity: true,
      run: async () => {
        try { await api.platformAgencyPlan(id, change); } catch (e) {
          if (!(e instanceof ApiClientError) || e.code !== 'shortens_paid_time') throw e;
          shortenPlan(a, change, words); // nothing was changed: ask again, in words that say time is lost
          return undefined;
        }
        await after();
        return odt(lang, 'planDone');
      },
    }), DURATION.base + 50);
  };
  const shortenPlan = (a: OwnerAgencyInsight, change: OwnerPlanChange, words: string) => {
    setTimeout(() => confirm({
      title: odt(lang, 'shortenAsk', { a: a.name }), body: odt(lang, 'shortenBody', { d: a.until ? dayText(lang, a.until) : '—', p: planName(lang, change.plan), t: words }), label: odt(lang, 'shorten'), danger: true, identity: true, done: odt(lang, 'planDone'),
      run: async () => { await api.platformAgencyPlan(id, { ...change, shorten: true }); await after(); },
    }), DURATION.base + 50);
  };
  const extend = (a: OwnerAgencyInsight, body: OwnerExtend) => {
    setExtendOpen(false);
    const m = counted(lang, body.months, 'month');
    setTimeout(() => confirm({
      title: odt(lang, 'extendAsk', { a: a.name }), body: 'amount' in body ? odt(lang, 'extendPaidBody', { m, n: egp(lang, body.amount) }) : odt(lang, 'extendGiftBody', { m }), label: odt(lang, 'extend'), identity: true,
      run: async () => { const r = await api.platformAgencyExtend(id, body); await after(); return odt(lang, 'extendDone', { d: dayText(lang, r.paidUntil) }); },
    }), DURATION.base + 50);
  };
  return (
    <OwnerPage q={q} testID="owner-agency">
      {({ insight: a }) => (
        <>
          <SectionCard testID="agency-head" title={a.name} subtitle={a.lastSeen ? odt(lang, 'lastSeen', { d: dayText(lang, a.lastSeen) }) : odt(lang, 'neverSeen')}>
            <View style={ownerStyles.tags}>
              <HealthPill health={a.health} lang={lang} />
              {a.suspended ? <StatusLine label={odt(lang, 'suspended')} tone="critical" icon="ban" /> : null}
              {a.isTest ? <Tag label={odt(lang, 'test')} tone="warn" /> : null}
            </View>
            {a.reasons.length ? (
              <View style={ownerStyles.tight}>
                <Muted>{odt(lang, 'whyRisk')}</Muted>
                {a.reasons.map((r) => <Text key={r.id} variant="body" weight="bold" style={{ color: colors.text }}>{reasonText(lang, r)}</Text>)}
              </View>
            ) : null}
            {a.contact ? <Button testID="agency-whatsapp" variant="whatsapp" icon="chat" label={`${odt(lang, 'whatsappOwner')}: ${a.contact.name}`} onPress={() => Linking.openURL(`https://wa.me/${waNumber(a.contact!.phone)}`).catch(() => undefined)} /> : null}
          </SectionCard>
          {a.pending.length ? <PendingPayments items={a.pending.map((p) => ({ ...p, agencyId: a.id, agencyName: a.name }))} lang={lang} page="agency" /> : null}
          <SectionCard title={odt(lang, 'planMoney')}>
            <LinkRow first title={planName(lang, a.plan)} detail={[labelOf(lang, 'src', a.source), a.until ? odt(lang, 'until', { d: dayText(lang, a.until) }) : null].filter(Boolean).join(' · ')} />
            <MoneyRow label={odt(lang, 'monthlyValue')} value={egp(lang, a.monthlyEgp)} />
            <MoneyRow label={odt(lang, 'paid30')} value={egp(lang, a.paidEgp30)} />
            <MoneyRow label={odt(lang, 'paidAll')} value={egp(lang, a.paidEgpAll)} />
            <MoneyRow label={odt(lang, 'ai30')} value={egp(lang, a.aiEgp30)} />
            {a.payments.length ? <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{odt(lang, 'payments')}</Text> : null}
            {a.payments.map((p) => <LinkRow key={p.id} title={paymentWhat(lang, p)} value={egp(lang, p.amountEgp)} detail={`${labelOf(lang, 'st', p.status)} · ${dayText(lang, p.at)}`} />)}
          </SectionCard>
          <SectionCard title={odt(lang, 'usage')} subtitle={odt(lang, 'usageHint')}>
            <Muted>{[odt(lang, 'people', { a: num(a.activeWeek), b: num(a.brokers) }), counted(lang, a.units, 'unit'), odt(lang, 'leads30', { n: counted(lang, a.leads30, 'lead') })].join(' · ')}</Muted>
            <TrendLine id="days" lang={lang} label={odt(lang, 'days14')} points={a.days.map((d) => ({ at: shortDay(lang, d.day), v: d.n }))} format={num} />
            {a.actions.map((x, i) => <LinkRow key={x.id} first={i === 0} title={labelOf(lang, 'act', x.id)} value={`${num(x.week)} (${num(x.prevWeek)})`} />)}
          </SectionCard>
          <SectionCard title={odt(lang, 'errorsHit')}>
            {a.errors.length === 0 ? <Muted>{odt(lang, 'noErrors')}</Muted> : null}
          </SectionCard>
          {a.errors.map((p) => <ProblemCard key={p.key} p={p} lang={lang} page="agency" />)}
          <SectionCard title={odt(lang, 'team')}>
            {a.people.length === 0 ? <Muted>{odt(lang, 'noPeople')}</Muted> : null}
            {a.people.map((p, i) => (
              <LinkRow key={p.id} first={i === 0} title={p.name} detail={`${labelOf(lang, 'role', p.role)} · ${p.lastActive ? odt(lang, 'lastSeen', { d: dayText(lang, p.lastActive) }) : odt(lang, 'neverActive')}`} />
            ))}
          </SectionCard>
          <AgencyExtras a={a} lang={lang} />
          <SectionCard title={odt(lang, 'control')}>
            <View style={ownerStyles.between}>
              <View style={ownerStyles.grow}>
                <Text variant="body" style={{ color: colors.text }}>{odt(lang, 'testSwitch')}</Text>
                <Muted>{odt(lang, 'testHint')}</Muted>
              </View>
              <BusySwitch testID="agency-test" accessibilityLabel={odt(lang, 'testSwitch')} value={a.isTest} onValueChange={(on) => save(() => api.platformAgencyTest(id, on))} />
            </View>
            <Text variant="body" style={{ color: colors.text }}>{odt(lang, 'source')}</Text>
            <Chips<SignupSource> soft value={(a.signupSource as SignupSource | null) ?? ''} onChange={(s) => save(() => api.platformAgencySource(id, s === a.signupSource ? null : s))}
              options={SIGNUP_SOURCES.map((s) => ({ value: s, label: labelOf(lang, 'so', s) }))} />
            {a.nextPlan ? <Muted>{odt(lang, 'nextPlan', { p: planName(lang, a.nextPlan), d: a.nextPlanFrom ? dayText(lang, a.nextPlanFrom) : '' })}</Muted> : null}
            {a.canExtend === false ? null : <Button testID="agency-extend" variant="secondary" label={odt(lang, 'extend')} onPress={() => setExtendOpen(true)} />}
            <Button testID="agency-plan" variant="secondary" label={odt(lang, 'changePlan')} onPress={() => setPlanOpen(true)} />
            <Button testID="agency-credits" variant="secondary" label={odt(lang, 'giveCredits')} onPress={() => setAsking('credits')} />
            {a.canExtend !== false ? <Button testID="agency-seats" variant="secondary" label={odt(lang, 'addSeats')} onPress={() => setAsking('seats')} /> : null}
            {a.suspended
              ? <Button testID="agency-resume" variant="secondary" label={odt(lang, 'resume')} onPress={() => resume(a)} />
              : <Button testID="agency-suspend" variant="critical" label={odt(lang, 'suspend')} onPress={() => suspend(a)} />}
          </SectionCard>
          <PlanSheet key={`${a.plan}-${a.until}-${a.source}`} a={a} lang={lang} visible={planOpen} onClose={() => setPlanOpen(false)} onReview={(change, words) => changePlan(a, change, words)} />
          <ExtendSheet key={`extend-${a.until}`} lang={lang} visible={extendOpen} onClose={() => setExtendOpen(false)} onReview={(body) => extend(a, body)} />
          {asking ? <AskSheet key={asking} lang={lang} visible numeric onClose={() => setAsking(null)} title={odt(lang, asking === 'credits' ? 'giveCredits' : 'addSeats')}
            label={odt(lang, asking === 'credits' ? 'creditsField' : 'seatsField')} onReview={(_v, n) => give(a, asking, n)} /> : null}
          {sheet}
        </>
      )}
    </OwnerPage>
  );
});
