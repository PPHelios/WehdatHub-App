/**
 * What the platform owner's pages read and send (`/platform/...`): shapes only, the calls are in api.ts. Money is whole EGP,
 * dates are ISO strings. Ids the app does not know yet (a new need, a new action) are shown as they come, never dropped.
 */
export type OwnerScreenName = 'agencies' | 'agency' | 'money' | 'problems' | 'growth' | 'quality' | 'web';
/** Where a tile or a need leads. `path` is a page of the website (screen "web"). */
export interface OwnerTarget { screen: OwnerScreenName; filter?: string; id?: string; path?: string }

export const OWNER_KPIS = ['monthly_revenue', 'paying', 'trial_paid', 'active_agencies', 'active_people', 'at_risk', 'people_errors', 'uptime'] as const;
export type OwnerKpiId = (typeof OWNER_KPIS)[number];
export type OwnerTone = 'good' | 'warn' | 'bad' | 'neutral';
export interface OwnerKpi { id: OwnerKpiId; value: number | null; unit: 'egp' | 'count' | 'pct'; prev: number | null; target: number | null; tone: OwnerTone; extra: Record<string, number | null>; open: OwnerTarget }
export interface OwnerMonth { month: string; collected: number; monthly: number }
export interface OwnerToday { asOf: string; kpis: OwnerKpi[]; needs: { id: string; count: number; target: OwnerTarget; /** The longest wait among what needs approval. */ oldestAt?: string }[]; trend: OwnerMonth[] }

export const OWNER_AGENCY_FILTERS = ['all', 'risk', 'paying', 'trial', 'ending', 'low_credits', 'quiet', 'new', 'lapsed', 'lost', 'active', 'people_errors', 'suspended', 'test'] as const;
export type OwnerAgencyFilter = (typeof OWNER_AGENCY_FILTERS)[number];
/** `none`: not judged (a test agency, suspended, never paid, or gone more than two weeks). */
export type OwnerHealth = 'risk' | 'watch' | 'new' | 'good' | 'none';
export interface OwnerReason { id: string; [param: string]: string | number | null | undefined }
export interface OwnerAgencyRow {
  id: string; name: string; plan: string; source: 'paid' | 'trial' | 'pilot' | 'free'; until: string | null; monthlyEgp: number;
  brokers: number; activeWeek: number; units: number; leads30: number; lastSeen: string | null;
  health: OwnerHealth; reasons: OwnerReason[]; canExtend?: boolean; nextPlan?: string | null; nextPlanFrom?: string | null; isTest: boolean; suspended: boolean; signupSource: string | null;
}
export interface OwnerAgencies { items: OwnerAgencyRow[]; counts: Partial<Record<OwnerAgencyFilter, number>> }

export interface OwnerAgencyPayment { id: string; kind: string; plan: string | null; months: number | null; amountEgp: number; status: string; gift?: boolean; at: string }
export interface OwnerAgencyInsight extends OwnerAgencyRow {
  people: { id: string; name: string; role: string; lastActive: string | null }[];
  actions: { id: string; week: number; prevWeek: number }[];
  days: { day: string; n: number }[];
  errors: OwnerProblem[];
  aiEgp30: number; paidEgp30: number; paidEgpAll: number;
  /** The one payment that can still be undone. Missing on an older server, as the fields below. */
  undoId?: string | null; leaveReason?: LeaveReason | null; founding?: boolean; priceLocked?: boolean;
  payments: OwnerAgencyPayment[]; pending: OwnerAgencyPayment[];
  contact: { name: string; phone: string } | null;
}

export interface OwnerPayment { id: string; agencyId: string; agencyName: string; kind: string; plan: string | null; months: number | null; amountEgp: number; reference: string | null; at: string; proofRef?: string | null; reported?: boolean; hasImage?: boolean; refUsed?: boolean }
export interface OwnerMove { egp: number; items: { id: string; name: string; egp: number }[] }
export interface OwnerMoney {
  month: string; collected: number; monthly: number;
  movement: { start: number; new: OwnerMove; upgraded: OwnerMove; downgraded: OwnerMove; lost: OwnerMove; end: number };
  aiEgp: number; fixedEgp: number; profit: number;
  byPlan: { id: string; name: { ar: string; en: string }; count: number; egp: number }[];
  monthlyProfit?: number;
  renewals?: { id: string; name: string; plan: string; until: string; egp: number | null }[];
  expired?: { id: string; agencyId: string; agencyName: string; amountEgp: number }[];
  costs: { id: string; name: string; aiEgp: number; paidEgp: number }[];
  trend: OwnerMonth[]; pending: OwnerPayment[];
}

export const LEAVE_REASONS = ['price', 'missing_feature', 'hard_to_use', 'not_using', 'other_tool', 'closed_business', 'other'] as const;
export type LeaveReason = (typeof LEAVE_REASONS)[number];

export interface OwnerService {
  maintenance: boolean; message: string; minAppVersion: string;
  backup: { setUp: boolean; ok?: boolean; at?: string | null; stale?: boolean };
}

export interface OwnerGrowth {
  funnel: { id: string; n: number }[];
  staying: { month: string; size: number; m1: number | null; m2: number | null; m3: number | null }[];
  sources: { id: string; signups: number; paid: number }[];
  lost: { id: string; name: string; month: string; egp: number; lastSeen: string | null; reason?: LeaveReason | null }[];
}

export interface OwnerQuality {
  slowScreens: { screen: string; channel: string; p50: number; p95: number; n: number }[];
  notifications: { sent: number; failed: number; stuck: number };
  searches: { total: number; zero: number };
  versions: { platform: string; version: string; people: number }[];
  features: { id: string; people: number; uses: number }[];
  peopleTrend: { week: string; people: number; agencies: number }[];
  reports: { open: number; oldestAt: string | null };
  crashUrl: string | null;
}

export type OwnerProblemKind = 'error' | 'report' | 'slow';
export type OwnerProblemState = 'open' | 'fixed' | 'ignored';
export interface OwnerProblem {
  key: string; kind: OwnerProblemKind; title: string; source: string | null; where: string | null; n: number; people: number;
  agencies: { id: string; name: string }[]; firstAt: string; lastAt: string; state: OwnerProblemState; cameBack: boolean; isTest: boolean;
  lastId: string; stack: string | null; versions: string[]; reporter: { name: string | null; agency: string | null } | null;
}
export interface OwnerProblems { items: OwnerProblem[]; counts: { errors: number; reports: number; slow?: number } }

export type OwnerTargets = Partial<Record<OwnerKpiId, number | null>>;
export interface OwnerWhatsAppUsage {
  month: string;
  total: number;
  auth: number;
  loginCodes: number;
  signupCodes: number;
  welcomeMsgs: number;
  enabled: boolean;
  allowOverCap: boolean;
  authCap: number;
  totalCap: number;
  free: number;
  warnAt: number;
}
export interface OwnerSettings {
  signupOpen: boolean;
  paymentChannels: { sms: boolean; telegram: boolean } | null;
  targets: OwnerTargets;
  whatsapp?: OwnerWhatsAppUsage;
}
/** A paid plan until a day (YYYY-MM-DD) or for some months from today, or a free pilot. */
export type OwnerPlanChange = { plan: string; /** Needed to cut time the agency already has; without it the server answers `shortens_paid_time`. */ shorten?: true } & ({ until: string } | { months: number } | { pilot: true });
/** Months added to the paid time (1 to 36): with the whole EGP received, or as a gift that is never counted as revenue. */
export type OwnerExtend = { months: number } & ({ amount: number } | { gift: true });
/** What a new agency starts on: a free pilot with no end, a guided 14-day pilot, or the 14-day trial. */
export const NEW_AGENCY_PLANS = ['pilot', 'pilot14', 'trial'] as const;
export type NewAgencyPlan = (typeof NEW_AGENCY_PLANS)[number];
/** An open account deletion. `dueAt` null: not confirmed with a code yet, so nothing is to be erased. */
export interface OwnerDeletion { id: string; scope: string; source: string | null; agency: string | null; person: string | null; role: string | null; createdAt: string; confirmedAt: string | null; dueAt: string | null }

/** Where a new account heard about us. The server ignores a value it does not know. */
export const SIGNUP_SOURCES = ['facebook', 'instagram', 'google', 'friend', 'referral', 'team', 'other'] as const;
export type SignupSource = (typeof SIGNUP_SOURCES)[number];

/** What waits for the platform owner: sign-ups, extra-credit requests and referral rewards. */
export interface OwnerApprovals {
  signups: { id: string; name: string; person: string | null; phone: string | null; at: string }[];
  creditRequests: { id: number; agencyId: string; agencyName: string; person: string | null; credits: number; note: string | null; at: string }[];
  referrals: { id: string; referrerName: string; name: string | null }[];
}
