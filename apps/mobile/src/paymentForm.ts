import { parseMoney, paymentFrequency, type MaintenanceDue, type PaymentFrequency, type PaymentInput, type PaymentOfferReason, type PaymentOptionRequest, type PaymentPlanInput, type PaymentResale, type PaymentSource, type PaymentSourcePlan } from '@wehdathub/shared';

// The calculator's typed fields, and what they mean as the shared math's input. Pure.

export interface ResaleForm { toOwner: string; transferFee: string; clubFee: string; remaining: string; installment: string }
export interface OptionForm {
  planKey: string; downPct: string; downAmount: string; years: string; /** '' only on a resale unit that stores none: never guessed. */ frequency: PaymentFrequency | '';
  deliveryPct: string; discount: string; maintenance: string; maintenanceDue: MaintenanceDue | ''; fees: string[]; resale: ResaleForm | null;
}

export const CUSTOM = 'custom';
/** More than these is a typing mistake, and would build thousands of rows. */
const MAX_YEARS = 30;
const MAX_ROWS = 600;

const text = (v: unknown) => (v === null || v === undefined || v === 0 ? '' : String(v));

export function planForm(source: PaymentSource, plan?: PaymentSourcePlan): OptionForm {
  const p: Partial<PaymentPlanInput> = plan?.plan ?? {};
  const r = source.unit?.resale;
  const { rules } = source;
  return {
    planKey: plan?.key ?? CUSTOM,
    downPct: plan ? text(p.down_payment_pct) : text(rules.min_down_payment_pct ?? 10),
    downAmount: text(p.down_payment_amount),
    years: plan ? String(p.years ?? 0) : String(rules.max_years ?? 5),
    frequency: r ? (r.frequency ? paymentFrequency(r.frequency) : '') : paymentFrequency(p.frequency ?? rules.frequencies?.[0]),
    deliveryPct: text(p.delivery_pct), discount: text(p.discount_pct),
    maintenance: String((plan ? p.maintenance_pct : rules.maintenance_pct) ?? ''),
    maintenanceDue: p.maintenance_due ?? rules.maintenance_due ?? '',
    fees: plan?.fees ?? [],
    resale: r ? { toOwner: String(r.to_owner ?? ''), transferFee: text(r.transfer_fee), clubFee: text(r.club_fee), remaining: String(r.remaining ?? ''), installment: text(r.installment) } : null,
  };
}

/** A typed number (Arabic digits, "2.5 مليون"): undefined when empty, null when it is not a number. */
export function typed(value: string): number | null | undefined {
  const s = value.replace(/[%٪]/g, '').replace(/٫/g, '.').trim();
  return s ? parseMoney(s) : undefined;
}

const sourcePlan = (form: OptionForm, source: PaymentSource) => source.plans.find((p) => p.key === form.planKey);

/** A plan's fees come with it; the developer's optional ones the person ticked stay. */
export function switchPlan(form: OptionForm, source: PaymentSource, key: string): OptionForm {
  const next = planForm(source, source.plans.find((p) => p.key === key));
  const own = new Set(source.plans.flatMap((p) => p.fees ?? []));
  return { ...next, fees: [...new Set([...form.fees.filter((f) => !own.has(f)), ...next.fees])] };
}

/** The plan these fields describe, on top of the chosen plan (which keeps its milestones and splits). null: a field is not a number. */
export function toPlan(form: OptionForm, source: PaymentSource): PaymentPlanInput | null {
  const base: PaymentPlanInput = { ...sourcePlan(form, source)?.plan };
  delete base.down_payment_amount;
  const values = [form.downPct, form.downAmount, form.years, form.deliveryPct, form.discount, form.maintenance].map(typed);
  if (values.includes(null)) return null;
  const [downPct, downAmount, years, deliveryPct, discount, maintenance] = values as (number | undefined)[];
  if ((years ?? 0) > MAX_YEARS || [downPct, deliveryPct, discount, maintenance].some((n) => (n ?? 0) > 100)) return null;
  return {
    ...base,
    down_payment_pct: downPct ?? 0,
    ...(downAmount !== undefined ? { down_payment_amount: downAmount } : {}),
    years: years ?? 0, frequency: form.frequency || 'quarterly', delivery_pct: deliveryPct ?? 0, discount_pct: discount ?? 0,
    maintenance_pct: maintenance ?? null,
    ...(form.maintenanceDue ? { maintenance_due: form.maintenanceDue } : {}),
  };
}

/** undefined: not a resale unit. null: a field is not a number. */
function toResale(form: OptionForm, source: PaymentSource): PaymentResale | null | undefined {
  const base = source.unit?.resale;
  if (!form.resale || !base) return undefined;
  const r = form.resale;
  const values = [r.toOwner, r.transferFee, r.clubFee, r.remaining, r.installment].map(typed);
  // What the owner is asked for is never guessed.
  if (values.includes(null) || !r.toOwner.trim()) return null;
  const [toOwner, transferFee, clubFee, remaining, installment] = values.map((v) => v ?? 0) as number[];
  if (installment > 0 && remaining / installment > MAX_ROWS) return null;
  return { ...base, to_owner: toOwner, transfer_fee: transferFee, club_fee: clubFee, remaining, installment, frequency: form.frequency };
}

/** The price to calculate on: what was typed, else the unit's own. */
export function priceOf(price: string, source: PaymentSource): number {
  const own = typed(price);
  if (own !== undefined) return own ?? 0;
  const r = source.unit?.resale;
  return source.unit?.price ?? (r ? (r.to_owner || 0) + (r.remaining || 0) : 0);
}

export function toInput(form: OptionForm, price: string, source: PaymentSource): PaymentInput | null {
  const plan = toPlan(form, source);
  const resale = toResale(form, source);
  if (!plan || resale === null || typed(price) === null) return null;
  const fees = source.fees.filter((f) => form.fees.includes(f.key)).map(({ label, amount, due, currency }) => ({ label, amount, due, currency }));
  const chosen = sourcePlan(form, source);
  const deliveryMonths = chosen && chosen.delivery_months !== undefined ? chosen.delivery_months : source.delivery_months;
  return { price: priceOf(price, source), currency: source.unit?.currency || source.currency || 'EGP', start: source.start, deliveryMonths, plan, fees, ...(resale ? { resale } : {}) };
}

export function optionRequest(form: OptionForm, price: string, source: PaymentSource): PaymentOptionRequest | null {
  const input = toInput(form, price, source);
  if (!input) return null;
  const chosen = sourcePlan(form, source);
  return { ...(chosen ? { key: chosen.key, ...(chosen.name ? { title: chosen.name } : {}) } : {}), plan: input.plan, fees: form.fees, ...(input.resale ? { resale: input.resale } : {}) };
}

/** Lowered or taken out against the chosen plan (a custom one: the developer's rules). Checked even when the terms match. */
function cutReasons(plan: PaymentPlanInput, chosen: PaymentSourcePlan | undefined, rules: PaymentSource['rules']): PaymentOfferReason[] {
  const out: PaymentOfferReason[] = [];
  const floor = chosen ? chosen.plan.maintenance_pct : rules.maintenance_pct;
  if (floor != null && (plan.maintenance_pct ?? 0) < floor) out.push('maintenance');
  if (chosen) {
    const before = chosen.plan.milestones ?? [];
    const now = plan.milestones ?? [];
    const total = (list: typeof before) => list.reduce((sum, m) => sum + (m.pct || 0), 0);
    if ((plan.delivery_pct ?? 0) < (chosen.plan.delivery_pct ?? 0) || now.length < before.length || total(now) < total(before) - 1e-9) out.push('terms');
  }
  return out;
}

/** Why an option is outside the developer's limits, worked out on the phone (the server's quote replaces it when online). */
export function localReasons(input: PaymentInput, source: PaymentSource, downPct: number, planKey?: string): PaymentOfferReason[] {
  if (input.resale) return [];
  const { rules, unit } = source;
  const { plan } = input;
  const chosen = source.plans.find((p) => p.key === planKey);
  const developer = !unit?.resale || source.plans.length > 0;
  const cuts = developer ? cutReasons(plan, chosen, rules) : [];
  const under: PaymentOfferReason[] = unit?.price && input.price < unit.price ? ['price'] : [];
  // An approved plan's own terms are inside the rules by definition.
  const approved = plan.down_payment_amount === undefined && source.plans.some((p) => (['down_payment_pct', 'years', 'discount_pct'] as const).every((k) => (plan[k] || 0) === (p.plan[k] || 0)) && paymentFrequency(plan.frequency) === paymentFrequency(p.plan.frequency));
  if (approved) return [...under, ...cuts];
  const out: PaymentOfferReason[] = [];
  if (rules.min_down_payment_pct != null && downPct < rules.min_down_payment_pct) out.push('down_payment');
  if (rules.max_years != null && (plan.years ?? 0) > rules.max_years) out.push('years');
  // With no discount rule, the discount stops at the chosen plan's (a custom plan: the highest approved).
  const cap = rules.max_discount_pct ?? (developer ? (chosen ? chosen.plan.discount_pct ?? 0 : Math.max(0, ...source.plans.map((p) => p.plan.discount_pct ?? 0))) : null);
  if (cap != null && (plan.discount_pct ?? 0) > cap) out.push('discount');
  if (rules.frequencies?.length && (plan.years ?? 0) > 0 && !rules.frequencies.includes(paymentFrequency(plan.frequency))) out.push('frequency');
  return [...out, ...under, ...cuts];
}
