import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import type { Lang, PhaseInput, PlanInput } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { Button } from './Button';
import { Card } from './Card';
import { Chips } from './Chips';
import { Field } from './Field';
import { ChoiceSheet, Sheet } from './Sheet';
import type { ChoiceAsk } from './Sheet';
import { toast } from './Toast';

type Row = Record<string, unknown>;
type Phase = PhaseInput & { id?: string };
type Plan = Omit<PlanInput, 'milestone_pct' | 'milestone_months' | 'milestone_label' | 'fee_label' | 'fee_amount'> & { ms: { pct: string; months: string; label: string }[]; fees: { label: string; amount: string }[] };
const MAX_ROWS = 4;
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const FREQ = [['monthly', 'ppMonthly'], ['quarterly', 'ppQuarterly'], ['semi_annual', 'ppSemi'], ['annual', 'ppAnnual']] as const;
const STATUS = [['launching', 'ppLaunching'], ['selling', 'ppSelling'], ['sold_out', 'ppSoldOut']] as const;

const phaseOf = (r?: Row): Phase => ({ id: r ? s(r.id) : undefined, name: s(r?.name), status: (r?.status as Phase['status']) ?? 'selling', delivery_year: s(r?.delivery_year), delivery_quarter: s(r?.delivery_quarter) });
const planOf = (r?: Row): Plan => ({
  id: r ? s(r.id) : undefined, phase_id: s(r?.phase_id), name: s(r?.name), down_payment_pct: s(r?.down_payment_pct), years: s(r?.years), frequency: s(r?.frequency) || 'quarterly',
  discount_pct: s(r?.discount_pct), maintenance_pct: s(r?.maintenance_pct), maintenance_due: s(r?.maintenance_due), maintenance_splits: s(r?.maintenance_splits),
  ms: ((r?.milestones as { pct: unknown; due_after_months: unknown; label: unknown }[]) ?? []).map((m) => ({ pct: s(m.pct), months: s(m.due_after_months), label: s(m.label) })),
  fees: ((r?.extra_fees as { label: unknown; amount: unknown }[]) ?? []).map((f) => ({ label: s(f.label), amount: s(f.amount) })),
});
/** The body the server reads: parallel arrays for milestones and fees. Maintenance due and splits are sent back as they were, so an edit never resets them. */
export const planBody = (p: Plan): PlanInput => ({
  id: p.id, phase_id: p.phase_id || undefined, name: p.name.trim(), down_payment_pct: p.down_payment_pct, years: p.years, frequency: p.frequency, discount_pct: p.discount_pct,
  maintenance_pct: p.maintenance_pct, maintenance_due: p.maintenance_due || undefined, maintenance_splits: p.maintenance_splits || undefined,
  milestone_pct: p.ms.map((m) => m.pct), milestone_months: p.ms.map((m) => m.months), milestone_label: p.ms.map((m) => m.label),
  fee_label: p.fees.map((f) => f.label), fee_amount: p.fees.map((f) => f.amount),
});

/** Managers: add, edit and delete a project's phases and payment plans (the website's project page, same server rules). */
export function ProjectPlansEditor({ projectId, phases, plans, lang, onChanged }: { projectId: string; phases: Row[]; plans: Row[]; lang: Lang; onChanged: () => void }) {
  const { colors } = useTheme();
  const [phase, setPhase] = useState<Phase | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, done: () => void, okText = t(lang, 'savedOk')) => {
    setBusy(true);
    try {
      await fn();
      done();
      onChanged();
      toast(okText);
    } catch (e) {
      toast(errorText(e, lang) || t(lang, 'ppRetry'), true);
    } finally {
      setBusy(false);
    }
  };
  const confirmDelete = (fn: () => Promise<unknown>) => setAsk({ title: t(lang, 'ppDeleteAsk'), actions: [{ label: t(lang, 'delete'), variant: 'danger', onPress: () => { run(fn, () => undefined, t(lang, 'ppDeleted')); } }] });
  const setMs = (i: number, patch: Partial<Plan['ms'][number]>) => plan && setPlan({ ...plan, ms: plan.ms.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const setFee = (i: number, patch: Partial<Plan['fees'][number]>) => plan && setPlan({ ...plan, fees: plan.fees.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  return (
    <Card testID="project-plans-editor">
      <Text variant="heading" weight="bold" style={{ color: colors.text }}>{t(lang, 'ppPhases')}</Text>
      {phases.map((p) => (
        <View key={s(p.id)} style={styles.row}>
          <Text style={[styles.flex, { color: colors.text }]}>{s(p.name)}{p.delivery_year ? ` · ${s(p.delivery_year)}${p.delivery_quarter ? ` Q${s(p.delivery_quarter)}` : ''}` : ''}</Text>
          <Button testID={`phase-edit-${s(p.id)}`} size="sm" variant="secondary" label={t(lang, 'ppEdit')} onPress={() => setPhase(phaseOf(p))} />
          <Button testID={`phase-delete-${s(p.id)}`} size="sm" variant="quiet" label={t(lang, 'delete')} onPress={() => confirmDelete(() => api.deletePhase(projectId, s(p.id)))} />
        </View>
      ))}
      <Button testID="phase-add" size="sm" variant="secondary" label={t(lang, 'ppAddPhase')} onPress={() => setPhase(phaseOf())} />

      <Text variant="heading" weight="bold" style={{ color: colors.text }}>{t(lang, 'ppPlans')}</Text>
      {plans.map((p) => (
        <View key={s(p.id)} style={styles.row}>
          <View style={styles.flex}>
            <Text style={{ color: colors.text }}>{s(p.name)} · {s(p.down_payment_pct)}% · {s(p.years)} {lang === 'ar' ? 'سنين' : 'yrs'}</Text>
            {p.exception_status === 'needs_approval' ? <Text variant="caption" style={{ color: colors.danger }}>{t(lang, 'ppNeedsApproval')}</Text> : null}
          </View>
          {p.exception_status === 'needs_approval' ? <Button testID={`plan-approve-${s(p.id)}`} size="sm" label={t(lang, 'ppApprove')} disabled={busy} onPress={() => { run(() => api.approvePlan(projectId, s(p.id)), () => undefined); }} /> : null}
          <Button testID={`plan-edit-${s(p.id)}`} size="sm" variant="secondary" label={t(lang, 'ppEdit')} onPress={() => setPlan(planOf(p))} />
          <Button testID={`plan-delete-${s(p.id)}`} size="sm" variant="quiet" label={t(lang, 'delete')} onPress={() => confirmDelete(() => api.deletePlan(projectId, s(p.id)))} />
        </View>
      ))}
      <Button testID="plan-add" size="sm" variant="secondary" label={t(lang, 'ppAddPlan')} onPress={() => setPlan(planOf())} />

      <Sheet visible={Boolean(phase)} onClose={() => setPhase(null)} title={t(lang, 'ppPhases')} testID="phase-sheet">
        {phase ? (
          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
            <Field label={t(lang, 'ppPhaseName')} value={phase.name} onChangeText={(name) => setPhase({ ...phase, name })} testID="phase-name" />
            <Chips<Phase['status']> value={phase.status} onChange={(status) => setPhase({ ...phase, status })} options={STATUS.map(([v, k]) => ({ value: v, label: t(lang, k) }))} />
            <Field label={t(lang, 'ppYear')} value={phase.delivery_year} onChangeText={(delivery_year) => setPhase({ ...phase, delivery_year })} keyboardType="number-pad" />
            <Field label={t(lang, 'ppQuarter')} value={phase.delivery_quarter} onChangeText={(delivery_quarter) => setPhase({ ...phase, delivery_quarter })} keyboardType="number-pad" />
            <Button testID="phase-save" label={t(lang, 'save')} loading={busy} disabled={!phase.name.trim()} onPress={() => run(() => api.savePhase(projectId, { ...phase, name: phase.name.trim() }), () => setPhase(null))} />
          </ScrollView>
        ) : null}
      </Sheet>

      <Sheet visible={Boolean(plan)} onClose={() => setPlan(null)} title={t(lang, 'ppPlans')} testID="plan-sheet">
        {plan ? (
          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
            <Field label={t(lang, 'ppPlanName')} value={plan.name} onChangeText={(name) => setPlan({ ...plan, name })} testID="plan-name" />
            {phases.length ? (
              <Chips<string> value={plan.phase_id ?? ''} onChange={(phase_id) => setPlan({ ...plan, phase_id })}
                options={[{ value: '', label: t(lang, 'ppNoPhase') }, ...phases.map((p) => ({ value: s(p.id), label: s(p.name) }))]} />
            ) : null}
            <Field label={t(lang, 'ppDown')} value={plan.down_payment_pct} onChangeText={(down_payment_pct) => setPlan({ ...plan, down_payment_pct })} keyboardType="decimal-pad" testID="plan-down" />
            <Field label={t(lang, 'ppYears')} value={plan.years} onChangeText={(years) => setPlan({ ...plan, years })} keyboardType="decimal-pad" testID="plan-years" />
            <Chips<string> value={plan.frequency} onChange={(frequency) => setPlan({ ...plan, frequency })} options={FREQ.map(([v, k]) => ({ value: v, label: t(lang, k) }))} />
            <Field label={t(lang, 'ppDiscount')} value={plan.discount_pct ?? ''} onChangeText={(discount_pct) => setPlan({ ...plan, discount_pct })} keyboardType="decimal-pad" />
            <Field label={t(lang, 'ppMaint')} value={plan.maintenance_pct ?? ''} onChangeText={(maintenance_pct) => setPlan({ ...plan, maintenance_pct })} keyboardType="decimal-pad" />
            <Text weight="bold" style={{ color: colors.text }}>{t(lang, 'ppMilestones')}</Text>
            {plan.ms.map((m, i) => (
              <View key={i} style={styles.row}>
                <View style={styles.flex}><Field label={t(lang, 'ppMsPct')} value={m.pct} onChangeText={(pct) => setMs(i, { pct })} keyboardType="decimal-pad" testID={`ms-pct-${i}`} /></View>
                <View style={styles.flex}><Field label={t(lang, 'ppMsMonths')} value={m.months} onChangeText={(months) => setMs(i, { months })} keyboardType="number-pad" /></View>
                <View style={styles.flex}><Field label={t(lang, 'ppMsLabel')} value={m.label} onChangeText={(label) => setMs(i, { label })} /></View>
              </View>
            ))}
            {plan.ms.length < MAX_ROWS ? <Button testID="ms-add" size="sm" variant="secondary" label={t(lang, 'ppAddRow')} onPress={() => setPlan({ ...plan, ms: [...plan.ms, { pct: '', months: '', label: '' }] })} /> : null}
            <Text weight="bold" style={{ color: colors.text }}>{t(lang, 'ppFees')}</Text>
            {plan.fees.map((f, i) => (
              <View key={i} style={styles.row}>
                <View style={styles.flex}><Field label={t(lang, 'ppFeeLabel')} value={f.label} onChangeText={(label) => setFee(i, { label })} /></View>
                <View style={styles.flex}><Field label={t(lang, 'ppFeeAmount')} value={f.amount} onChangeText={(amount) => setFee(i, { amount })} keyboardType="number-pad" /></View>
              </View>
            ))}
            {plan.fees.length < MAX_ROWS ? <Button testID="fee-add" size="sm" variant="secondary" label={t(lang, 'ppAddRow')} onPress={() => setPlan({ ...plan, fees: [...plan.fees, { label: '', amount: '' }] })} /> : null}
            <Button testID="plan-save" label={t(lang, 'save')} loading={busy} disabled={!plan.name.trim() || !plan.down_payment_pct.trim()} onPress={() => run(() => api.savePlan(projectId, planBody(plan)), () => setPlan(null))} />
          </ScrollView>
        ) : null}
      </Sheet>
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="plan-confirm" />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  scroll: { maxHeight: 520 },
  form: { gap: spacing.sm, paddingBottom: spacing.lg },
});
