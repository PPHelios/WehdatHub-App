// The app's JSON API (backend /api/v1): types and a small typed client, shared by the mobile app and the future website.
import type { FeeDue, MaintenanceDue, PaymentFrequency, PaymentInput, PaymentOutcome, PaymentPlanInput, PaymentResale, PaymentResult } from './paymentMath';
import type { NewAgencyPlan, OwnerApprovals, OwnerAgencies, OwnerAgencyFilter, OwnerAgencyInsight, OwnerDeletion, OwnerExtend, OwnerGrowth, OwnerMoney, OwnerService, OwnerPlanChange, OwnerProblemKind, OwnerProblems, OwnerProblemState, OwnerQuality, OwnerSettings, OwnerTargets, OwnerToday, SignupSource } from './ownerApi';
import type { SupportAutocompleteItem, SupportCategory, SupportListResponse, SupportMessage, SupportStatus, SupportSummary, SupportTicket, SupportTicketDetail, SupportTrendPeriod, SupportTrends } from './supportApi';

/** What a client made of a showing. */
export const SHOWING_REASONS = ['liked', 'price', 'location', 'size', 'payment', 'offer'] as const;
export type ShowingReaction = (typeof SHOWING_REASONS)[number];

/** What an owner answered about a unit. */
export type OwnerAnswer = 'available' | 'price' | 'sold' | 'rented' | 'paused';
export interface UnitToConfirm { code: string; compound: string | null; property_type: string | null; answer: OwnerAnswer | null }
/** A unit with no photos, or with no price, area or place. broker: whose it is (managers only). */
export interface UnitToFix { code: string; compound: string | null; property_type: string | null; broker: string | null; missing: ('price' | 'area' | 'location')[] }
export interface UnitFixes {
  confirm: number; photos: { total: number; rows: UnitToFix[] }; details: { total: number; rows: UnitToFix[] };
  /** Managers: how many of each per broker. */ brokers: { id: string; name: string; confirm: number; photos: number; details: number }[];
}

/** A client's answer on one unit of a shortlist. */
export interface ShortlistAnswer { code: string; answer: 'like' | 'no' | 'viewing'; reason: 'price' | 'installment' | 'location' | 'size' | 'delivery' | 'other' | null }

export type Lang = 'ar' | 'en';
export type UnitStatus = 'active' | 'sold' | 'archived';
export type StatusCounts = Record<UnitStatus, number>;
/** What this person may do. The server decides; the app hides what is not allowed. */
export interface Rights { addUnits: boolean; editUnits: boolean; leads: boolean; search: boolean; team: boolean; owners: boolean; manager: boolean; agencyOwner: boolean; dataEntry: boolean; teamLead: boolean; recordMoney?: boolean }
/** The menu the server builds for this role (lib/navSpec.js on the server): the bottom tabs and the grouped More list. */
export interface NavLabel { ar: string; en: string }
export interface NavTab { key: string; label: NavLabel; icon: string; web: string | null; app: string | null; fab?: boolean }
/** family: the page this one is a tab of; inside: the row it is folded under (null: its own row); row: that row's own label. Older servers send none. */
export interface NavItem { key: string; label: NavLabel; icon: string; web: string | null; app: string | null; onBar: boolean; family?: string; inside?: string | null; row?: NavLabel }
export interface NavGroup { key: string; label: NavLabel; items: NavItem[] }
/** hubExtras: extra in-page tabs a section's hub shows (by section key), after the section's own rows. */
export interface Nav { role: string; tabs: NavTab[]; groups: NavGroup[]; hubExtras?: Record<string, NavItem[]> }
/** AI use per person (read only in the app): the agency's mode, this person's own allowance and use, and (managers) everyone. */
export interface SearchCreditMeter { used: number; limit: number | null; remaining: number | null }
export interface SearchCredits { personal: SearchCreditMeter; agency?: SearchCreditMeter }
export interface AiUsage {
  mode: 'pool' | 'per_user';
  defaultCredits: number | null;
  managerCanEdit: boolean;
  canEdit: boolean;
  mine: { allowance: number | null; used: number; remaining: number | null };
  people?: { id: string; name: string; role: string; override: number | null; allowance: number | null; used: number }[];
}
export interface ApiBroker { id: string; name: string; role: string; lang: Lang; avatarUrl?: string | null; email?: string | null }
export interface ApiAgency { id: string; name: string; slug: string; logoUrl: string | null }
/** Present only for the test number: its roles, its own role, and whether it may view NCH (read only). */
/** One first step: what it says and where it opens (the app maps `target` to a screen). `seen`: opening it is what ticks it. */
export interface ApiChecklistStep { id: string; label: string; why: string; target: string; unitCode?: string; done: boolean; optional?: boolean; seen?: boolean }
/** The first steps for this person; the server ticks them from their work. Closed ones carry no steps, except the answer that says they were just finished. */
export interface ApiChecklist { open: boolean; reopened?: boolean; steps?: ApiChecklistStep[]; done?: number; total?: number; next?: string | null; finished?: boolean }
/** One daily unused-feature tip shown on Home after First Steps closes. */
export interface ApiTip { id: string; title: string; body: string; target: string | null; href: string | null; unitCode?: string }
export interface ApiTipsState { open: boolean; paused: boolean; skips: number; items: ApiTip[]; index: number }
/** One open "Ask for help" request on a lead. */
export interface ApiLeadHelpRequest { id: string; note: string; to: 'team_lead' | 'manager' | 'owner'; by: string | null; mine: boolean; at: string }
export interface ApiOpenLeadRequest { id: string; ref: string; name: string | null; note: string; to: 'team_lead' | 'manager' | 'owner'; by: string | null; at: string }
/** One stop of the sample office tour: what to say, and the page it opens. */
export interface ApiTourStep { id: string; title: string; text: string; target: string; href: string }

/** The kind of workspace (GET /me): tier by seats, mode for this person, team style. Menus and pages use it to hide what does not apply. */
export interface ApiWorkspace { tier: 'solo' | 'team' | 'agency'; mode: 'solo' | 'team' | 'agency'; members: number; solo: boolean; teamStyle: 'shared' | 'structured'; analytics: boolean; teamWorkflowConfigured?: boolean }
export interface ApiTestSwitch { roles: string[]; role: string; people?: { id: string; name: string; role: string }[]; actingAs?: string | null; canView: boolean; viewing: boolean; staging?: boolean; refreshedAt?: string | null }
export interface LoginResult { token: string; expiresAt: string; broker: ApiBroker; agency: ApiAgency }

export interface ApiUnit {
  id: string;
  code: string;
  status: 'active' | 'sold' | 'archived';
  title: string | null;
  propertyType: string | null;
  dealType: string | null;
  price: number | null;
  priceText: string | null;
  currency?: string | null;
  rentPeriod?: 'monthly' | 'yearly' | string | null;
  area: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  compound: string | null;
  compoundEn?: string | null;
  /** The compound's phase the unit is filed under (Madinaty B10), in Arabic and English; null when none. */
  phase?: string | null;
  phaseEn?: string | null;
  district: string | null;
  city: string | null;
  finishing: string | null;
  furnishing: string | null;
  floor: number | string | null;
  isReady: boolean | null;
  delivery: { year: number; quarter: number | null } | null;
  downPayment: number | null;
  installmentYears: number | null;
  installmentValue: number | null;
  confirmedAt: string | null;
  updatedAt: string | null;
  mine: boolean;
}
export interface ApiUnitListItem extends ApiUnit { photo: string | null }
export interface ApiUnitDetail extends ApiUnit {
  canEdit?: boolean;
  canEditColleague?: boolean;
  canDelete?: boolean;
  isPrimary?: boolean; isResale?: boolean;
  priceComparison?: { place: string; perM2: number; median: number; units: number; diffPct: number | null } | null;
  canManagePrivate?: boolean;
  colleagueEdit?: { version: number; description: string | null };
  features: string[];
  images:{ id: string; url: string; position: number }[];
  internalFiles?: { id: string; url: string; position: number; role: string }[];
}
export type TodayTaskKind = 'late' | 'viewing' | 'hot' | 'call' | 'matches';
export type TodayAgendaFilter = 'all' | 'calls' | 'viewings';
export interface TodayTask { ref: string; name: string | null; kind: TodayTaskKind; at: string | null; unitCode: string | null; phone: string | null; matches: number | null; nextViewing?: boolean }
export interface TodayOldUnit { code: string; line: string; days: number; hidden: boolean }
/** The cards under the task list, by role. A card with nothing in it is null. */
export interface TodayCards {
  money?: { scope: 'agency' | 'personal'; paid: DealMoneyFigure; received?: DealMoneyFigure } | null;
  moneyFollowUps?: string[];
  moneyPayouts?: string[];
  moneyHandovers?: string[];
  oldUnits: { total: number; items: TodayOldUnit[] } | null;
  target: { deals: number; commission: number; targetDeals: number | null; targetCommission: number | null; daysLeft: number } | null;
  ops: { unassigned: number; uncontactedOld: number; overdue: number; team: boolean } | null;
  commissions: { overdue: number; registrations: number } | null;
  approvals: { access: number; names: number } | null;
}
interface DealMoneyFigure {
  original: string[];
  egp: { display: string; missing: string[]; appliedRates?: Record<string, string> };
}
export interface DealMoneySummary {
  scope: 'personal' | 'agency';
  paid: DealMoneyFigure & { weekly: { currency: string; week: number; amount: string }[] };
  received?: DealMoneySummary['paid'];
  with_brokers?: DealMoneySummary['paid'];
  target: { deals: number; commission: number; target_deals: number | null; target_commission: number | null; scope: 'personal' | 'agency' | 'team' };
  ownTarget?: DealMoneySummary['target'] | null;
}
export interface DealFinanceDefaults {
  presets: Partial<Record<'resale' | 'rental' | 'developer', string>>;
  defaultRate?: string | null;
}
export interface LeaseRow { dealCancelled?: boolean; unassigned?: boolean; ownerName?: string | null; hasOwnerPhone?: boolean; hasTenantPhone?: boolean; broker_id?: string | null; broker_avatar_url?: string | null; broker_avatar_hidden?: boolean; canManage?: boolean; startDate?: string; months?: number; doneNote?: string | null; code: string; tenant_name: string | null; tenant_ref: string | null; broker_name: string | null; rent: number | null; end: string; daysLeft: number; done: boolean; doneKind: string | null }
export type SearchHomePriorityUrgency = 'high' | 'medium' | 'low';
export type SearchHomePriorityAction =
  /** mine: true on the viewer's own items; the list then shows only their leads. */
  | { kind: 'queue'; queue: LeadQueue; mine?: boolean; team?: 'members' }
  | { kind: 'leads_tab'; tab: LeadTab; mine?: boolean; team?: 'members' }
  | { kind: 'screen'; screen: 'Sources' | 'Requests' | 'Owners' | 'Commissions' | 'Leases'; soon?: boolean }
  | { kind: 'intake' }
  | { kind: 'lead'; ref: string }
  | { kind: 'units_missing_photos' }
  | { kind: 'units_old' };
/** The app's own action shape for a Home tile (lead actions, ask the assistant), built from a HomeTile. */
export interface SearchHomePriority {
  id: string;
  /** It has waited long enough to be urgent. */
  aged?: boolean;
  /** One short reason line in the person's language, built from counts. */
  why?: string;
  urgency: SearchHomePriorityUrgency;
  count: number;
  action: SearchHomePriorityAction;
  /** Lead-queue items for owner/manager: the count per broker, biggest first. Missing for brokers and older servers. */
  byBroker?: { id: string; name: string; count: number }[];
  /** Lead cards: the top lead, and what this person may do to it. */
  lead?: { ref: string; version?: number; assigneeId?: string | null; lastAutoReminderAt?: string | null; recommendedBroker?: { id: string; name: string } | null; /** Overdue follow-ups: when the sample lead's follow-up was due (ISO). */ dueAt?: string | null };
  oldestAt?: string | null;
  canNudge?: boolean;
  canAssign?: boolean;
  extra?: Record<string, string | number | boolean | null>;
}
export interface LeadSeriesBucket {
  from?: string;
  to?: string;
  labels: string[];
  values: number[];
  total: number;
}
/** The home's window: today, the last 7 days (week) or the last 28 days (month). Same meaning on the server. */
export type HomeWindow = 'today' | 'week' | 'month';
/** Whose numbers the home shows: me, the team (team lead) or the agency (owner, manager). */
export interface HomeAssistantContext { scope: HomeScope; from: string; to: string }
export type HomeScope = 'me' | 'team' | 'agency';

export interface HomeLeadStageCount { stage: LeadStage; count: number }

export interface HomeColdOutputs { scope: HomeScope; from: string; to: string; leads: number; units: number }
export interface HomeColdOutputFilter { scope: HomeScope; from: string; to: string; kind: "lead_created" | "unit_created" }

export interface MoneyFigure {
  display: string;
  missing: string[];
  original: string[];
  currencies?: { currency: string; amount: string; rate: string | null; rateSavedAt: string | null; egp: string | null }[];
}
export interface CommissionFigure extends MoneyFigure {
  collections?: Record<'collected' | 'outstanding' | 'untracked', MoneyFigure>;
}
export interface HomeMoneyFigure extends CommissionFigure {
  from: string;
  to: string;
}

/** The Home's scope and the scopes this person may switch between (the default first). */
export interface HomeAttention { scope: HomeScope; scopeName: string; scopes: HomeScope[] }

/** Where a Home tile opens, before the app adds the scope (mine / team). */
export interface HomeTileOpen {
  leads?: { tab?: string; queue?: string };
  calendar?: 'today' | 'overdue';
  screen?: 'sources' | 'team' | 'access-requests' | 'owners' | 'commissions';
  anchor?: string;
  leases?: Record<'expired' | 'soon' | 'unassigned', Record<string, string | boolean>>;
}
/**
 * One Home tile, in the server's final order (server domain/urgency.js homeTiles): web and app draw the same list.
 * Known keys: intake, intake_failed, unassigned, claimable, waiting, new_leads, overdue_calls, calls_today, hot, after_viewing,
 * stuck, no_next_step, overdue_viewings, viewings_today, tomorrow, quiet_brokers, approvals, owner_names, commissions, leases.
 * An unknown key still draws as a plain tile with its label.
 */
export interface HomeTile {
  key: string;
  label: string;
  hint: string;
  /** null for leases: its three numbers are never added together. */
  count: number | null;
  tone: 'urgent' | 'normal';
  oldestAt?: string;
  open?: HomeTileOpen;
  leases?: { expired: number; soon: number; unassigned: number };
  /** Lead queues for owner, manager and team lead: the count per broker, biggest first. */
  byBroker?: { id: string; name: string; count: number }[];
  lead?: SearchHomePriority['lead'];
  canNudge?: boolean;
  canAssign?: boolean;
}

/** The home's live lead card (server services/liveLeads.js): new leads to contact with the time left, or leads waiting for a broker. */
export interface LiveLeadItem {
  /** The lead's version when the card was built: sent back with Take it and I reached them, so a change made meanwhile is a conflict. */
  version?: number;
  ref: string; name: string; phone: string | null; source: string | null; want: string | null;
  broker: { id: string; name: string; me: boolean } | null; since: string; waitingMinutes: number;
  timer: { dueAt: string; secondsLeft: number; totalSeconds: number; running: boolean; startsAt: string | null } | null;
}
export interface LiveLeads {
  kind: 'countdown' | 'assign'; items: LiveLeadItem[]; total: number; more: number;
  suggested?: { id: string; name: string; openLeads: number } | null; choices?: { id: string; name: string; openLeads: number }[];
}

/** Why a unit fits a client's request (server domain/matchReasons.js). "unknown": the unit does not say. */
export interface MatchReason { key: string; state: 'yes' | 'unknown' | 'no'; text: string }

/** One offer or counter-offer on a lead (server services/leadOffers.js). Only the amount is always there. */
export interface LeadOffer {
  id: string; unit: string | null; by: 'client' | 'owner'; amount: number; amountText: string; depositText: string | null; validUntil: string | null;
  status: 'open' | 'expired' | 'countered' | 'accepted' | 'declined'; at: string; addedBy: string | null;
}

/** "Start here" on Home (server services/dailyList.js): who needs this person now, in order, one reason and one button each. */
export interface StartItem {
  id: string; kind: 'late_call' | 'late_showing' | 'new' | 'hot' | 'showing' | 'call' | 'matches' | 'broker' | 'review' | 'unit';
  name: string; reason: string; tone: string; actionLabel: string;
  action: 'call' | 'result' | 'matches' | 'open' | 'reassign' | 'review' | 'confirm';
  /** What finishing the row records; null when it leaves the list by itself. */
  done: 'contacted' | 'follow_up' | null;
  /** What else is due for this client and the last contact, shown when the row opens. */
  details?: string[];
  ref?: string; version?: number; phone?: string | null; code?: string | null; at?: string | null; broker?: string; count?: number;
}
export interface StartList { kind: 'people' | 'brokers' | 'entry'; /** "2 late · 1 new" */ summary?: string | null; items: StartItem[]; more: number }

export interface SearchHomeData {
  hour: number;
  /** Missing on an older server: the app then keeps the agenda. */
  start?: StartList | null;
  attention?: HomeAttention;
  liveLeads?: LiveLeads | null;
  units?: { total: number; items: TodayOldUnit[] } | null;
  completed?: number;
  ops?: TodayCards['ops'];
  overdue?: number;
  calls?: number;
  newLeads?: number;
  uncontacted?: number;
  noNextStep?: number;
  unassigned?: number;
  scope?: HomeScope;
  closings?: Record<"primary" | "resale" | "leases", { total: number; values: number[]; previous?: number }> | null;
  booked?: HomeMoneyFigure | null;
  commissionTrends?: Record<"resale" | "primary", HomeMoneyFigure & { values: number[] }> | null;
  cash?: Record<"received" | "paid", HomeMoneyFigure> | null;
  developer?: { from: string; to: string; expected: number; count: number; claimable: number; overdue: number } | null;
  targetProgress?: (DealMoneySummary["target"] & { from: string; to: string }) | null;
  leadStages?: { pipeline: HomeLeadStageCount[]; cohort: HomeLeadStageCount[]; from: string; to: string } | null;
  tomorrowViewings?: number;
  viewingsToday?: number;
  overdueViewings?: number;
  nextViewing?: TodayTask | null;
  waitingOver1h?: number;
  missingPhotos?: number;
  intake?: { disconnected: number; failed: number; channels?: { id: string; name: string; reason: string }[]; failedChannels?: { id: string; name: string; count: number }[] };
  approvals?: { access: number; names: number } | null;
  commissions?: { overdue: number; registrations: number } | null;
  leasesSoon?: number;
  waitingOver24h?: number;
  nearestLeaseDays?: number | null;
  expiredLeases?: number | null;
  unassignedLeases?: number | null;
  unitsAdded?: { from: string; to: string; total: number };
  coldCallDue?: TodayData["coldCallDue"];
  coldCallCampaigns?: TodayData["coldCallCampaigns"];
  coldOutputs?: HomeColdOutputs | null;
  newLeadsSeries?: { today: LeadSeriesBucket; week: LeadSeriesBucket; month: LeadSeriesBucket } | null;
  /** What needs attention, urgent first; null when it could not load (then `failed` names "tiles"). */
  tiles?: { urgent: HomeTile[]; rest: HomeTile[] } | null;
  /** Sections that could not load; empty when all is well. A failed section is an error on screen, never "all clear". */
  failed?: string[];
  /** Team and Company: the viewer's own showing within the next hour. */
  reminder?: { ref: string; name: string | null; at: string } | null;
}
export interface ColdCallCallbackTask {
  id: string;
  sheetId: string;
  sheetTitle: string;
  name: string | null;
  phone: string | null;
  callbackAt: string | null;
  overdue: boolean;
  version: number;
}
/** Home: a caller's due cold calls (count only) and, for owners/managers, each open campaign run. */
export interface ColdCallDue { due: number; sheetId: string | null; done?: number; remaining?: number }
export interface ColdCallCampaignCard { runId: string; sheetId: string; campaign: string; sheet: string; attempted: number; eligible: number | null; newLeads: number; ownersAdded: number; unitsCreated: number; overdue: number; stalled: boolean }
export type ColdCallOutcomeKind = 'no_answer' | 'call_back' | 'not_interested' | 'wrong_number' | 'do_not_contact' | 'lead_created' | 'lead_linked' | 'owner_created' | 'owner_linked' | 'unit_created';
export interface ColdCallCaller { id: string | null; name: string | null; attempts: number; reached: number; leads: number; owners: number; units: number }
/** Figures for a run or a sheet. reachRate/coverage are null with nothing to divide by. */
export interface ColdCallFigures { attempts: number; attempted: number; reached: number; reachRate: number | null; lastCall: string | null; outcomes: Record<ColdCallOutcomeKind, number>; newLeads: number; existingLeads: number; ownersAdded: number; existingOwners: number; unitsCreated: number; callers: ColdCallCaller[]; trend: { day: string; attempts: number }[] }
export interface ColdCallResults extends ColdCallFigures {
  sheet: { id: string; title: string; status: string };
  run: { id: string; campaign_name: string; started_at: string; closed_at: string | null } | null;
  runs: { id: string; campaign_name: string; started_at: string; closed_at: string | null }[];
  eligible: number | null; coverage: number | null;
  unassigned: number; activeCallbacks: number; overdueCallbacks: number; pendingUnits: number;
  /** Closed runs: the figures when it closed, and what was logged after. */
  atClose?: { attempts: number; attempted: number; reached: number; reachRate: number | null } | null;
  late?: ColdCallFigures;
  /** Leads from these runs that later got viewings and signed deals; each deal counted once. Absent on older servers. */
  downstream?: { leads: number; leadsWithViewing: number; viewings: number; deals: number; commission: number };
}
export interface ColdCallRunCompare { days: number; runs: { id: string; campaign_name: string; started_at: string; closed_at: string | null; eligible: number | null; attempted: number; reached: number; reachRate: number | null; coverage: number | null; newLeads: number; ownersAdded: number; unitsCreated: number }[] }
export interface ColdCallOutcomeRows { kind: ColdCallOutcomeKind; rows: { id: string; occurred_at: string; row_id: string; row_num: number; name: string | null; phone_e164: string | null; status: ColdCallStatus; logged_by: string | null; assignee_name: string | null }[]; callers: { name: string; count: number }[]; total?: number; more?: boolean }
/** `failed`: sections that could not load (server Today.SECTIONS order); empty when all is well. */
export interface TodayData { failed?: string[]; counts: { followUpsToday: number; viewings: number; newLeads: number; coldCallCallbacks?: number }; tasks: TodayTask[]; coldCallCallbacks?: ColdCallCallbackTask[]; coldCallDue?: ColdCallDue | null; coldCallCampaigns?: ColdCallCampaignCard[] | null; moreTasks: number; leases?: { code: string; tenant: string | null; end: string; daysLeft: number }[]; cards?: TodayCards }
export interface LeadFollowUpChange { at: string; kind: 'call' | 'viewing'; unitCode?: string }
export interface LeadChange { stage?: LeadStage; note?: string; lostReason?: string; contacted?: boolean; followUp?: LeadFollowUpChange }
/** `/leads/command`: what the server read in the words. Nothing is saved by it. */
export type LeadCommandResponse =
  | { kind: 'search' }
  | { kind: 'command'; change: LeadChange; name?: string; candidates: { ref: string; name: string }[]; problem?: 'follow_up_past' | 'time_missing' | 'unit_not_found' | 'multiple_clients'; readToken?: string };
/** `requestId` is one per save: a retry with the same id is not written twice. */
export interface LeadUpdateInput extends LeadChange { version: number; requestId?: string; text?: string; readToken?: string }
export type LeadStage = 'new' | 'contacted' | 'interested' | 'viewing' | 'negotiation' | 'reservation' | 'won' | 'lost' | 'future_opportunity' | 'junk';
export const LEAD_STAGES: LeadStage[] = ['new', 'contacted', 'interested', 'viewing', 'negotiation', 'reservation', 'won', 'lost', 'future_opportunity', 'junk'];
export const SOLO_LEAD_STAGES: LeadStage[] = ['new', 'contacted', 'viewing', 'negotiation', 'won', 'lost'];
export function visibleLeadStages(workspace: ApiWorkspace | null | undefined, opts?: { includeJunk?: boolean; currentStage?: LeadStage | null }): LeadStage[] {
  if (!workspace || (workspace.tier !== 'solo' && workspace.mode !== 'solo')) return LEAD_STAGES;
  const out: LeadStage[] = opts?.includeJunk ? [...SOLO_LEAD_STAGES, 'junk'] : [...SOLO_LEAD_STAGES];
  if (opts?.currentStage && LEAD_STAGES.includes(opts.currentStage) && !out.includes(opts.currentStage)) out.push(opts.currentStage);
  return out;
}
export type CallOutcome = 'answered' | 'no_answer' | 'busy' | 'interested' | 'not_interested' | 'wrong_number' | 'call_later';
export type LeadMatchField = 'price_min' | 'price_max' | 'area_min' | 'area_max' | 'bedrooms_min';
export type LeadMatchAdjustments = { requestId: string } & Partial<Record<LeadMatchField, string>>;
export type LeadQueue = 'unassigned' | 'uncontacted' | 'new-under-1h' | 'delayed-first-contact' | 'waiting-over-1h' | 'late-response' | 'overdue' | 'viewings-tomorrow' | 'viewings' | 'approaching-sla' | 'opened-no-followup' | 'stuck';
export type LeadTab = 'all' | LeadStage | 'due_today' | 'overdue' | 'no_next_step' | 'upcoming' | 'rotation' | 'after_viewing' | 'hot' | 'no_answer' | 'calls_today' | 'overdue_calls' | 'viewings_today' | 'overdue_viewings' | 'calls_made_today' | `entered_${LeadStage}`;
export interface ApiLead {
  ref: string;
  name: string | null;
  phones: string[];
  kind: 'buyer' | 'tenant' | 'seller' | 'landlord';
  stage: LeadStage;
  lostReason: string | null;
  source: string | null;
  notes: string | null;
  nextFollowUpAt: string | null;
  followUpKind: 'call' | 'viewing' | null;
  followUpNote: string | null;
  lastContactAt: string | null;
  lastAttemptAt?: string | null;
  lastCallOutcome?: CallOutcome | null;
  assignee: string | null;
  assigneeId?: string | null;
  assigneeAvatarUrl?: string | null;
  assigneeRole?: string | null;
  /** The assignee's team lead's name (the assignee's own name when they are the team lead); absent on older servers. */
  assigneeTeamLeadName?: string | null;
  createdById?: string | null;
  createdByName?: string | null;
  version: number;
  /** The language chosen for this client's messages (empty: the broker's own setting). */
  lang?: 'ar' | 'en' | null;
}
export interface LeadsPage { items: ApiLead[]; more: boolean; total: number; offset: number; limit: number }
export interface LeadEvent { id: string; kind: string; at: string; by: string | null; text: string | null; stage: string | null; explanation?: string | null }
export interface TeamRules { /** False below the agency plan: only lead sharing and away dates apply. */ canRules?: boolean; rules: { enabled: boolean; wait_minutes: number; start: number; end: number; days: number[]; max_jumps: number }; roundRobin: boolean; order: string[]; brokers: { id: string; name: string; role: string; away: boolean; open: number }[] }
/** canManage: this viewer may restore or delete them (only the owner acts on managers). numberMoved: their number now belongs to someone else. */
export interface FormerMember { id: string; name: string; role: string; deactivatedAt: string | null; canManage?: boolean; numberMoved?: boolean }
/** What a portal enquiry message (Bayut, Dubizzle, Nawy) states. */
export interface PortalEnquiryRead { portal: string; name: string | null; link: string; listingNo: string | null }
/** canManage: this viewer may change, suspend or relink them (only the owner acts on managers and the owner). */
export interface TeamMember { id: string; name: string; role: string; teamLeadId?: string | null; avatarUrl?: string | null; me: boolean; away: boolean; open: number; overdue: number; soon: number; canManage?: boolean }
/** One matching offer of a project (Ask): a unit type with its numbers. */
export interface AskOffer { type?: string | null; area: number | null; floor: string | number | null; bedrooms?: number | null; price: number | null; down: number | null; monthly: number | null; years?: number | null; discount_pct?: number | null }
/**
 * One project card, the same in the catalogue and in Ask. The Ask answer carries the readable fields (developer, place, governorate, delivery,
 * facts); the catalogue list may carry the project's raw columns instead (district, city, developer_name, bedroom_options, units, plans ...).
 */
export interface ProjectCard {
  id?: string;
  name: string;
  name_en?: string | null;
  developer?: string | null;
  developer_name?: string | null;
  developer_name_en?: string | null;
  place?: string | null;
  governorate?: string | null;
  district?: string | null;
  city?: string | null;
  status?: string | null;
  delivery?: string | null;
  delivery_year?: number | null;
  delivery_quarter?: number | null;
  delivery_raw?: string | null;
  price_from?: number | string | null;
  area_acres?: number | string | null;
  down_pct_min?: number | string | null;
  years_max?: number | string | null;
  bedroom_options?: number[] | null;
  facts?: { label: string; value: string }[];
  cover_url?: string | null;
  units?: number;
  plans?: number;
  offers_count?: number;
  offers?: AskOffer[];
  /** How many offers match in all (offers lists at most 5). */
  offers_total?: number;
  /** A project without offers: the notes lines that fit, never invented. */
  free_text?: string | null;
  /** What to send a client on WhatsApp. */
  client_text?: string;
  /** Why the project is listed: place, features, developer, price, area, bedrooms, down, installment. */
  matched?: string[];
  /** Asked fields missing on an incomplete (needs-check) project. */
  missing?: string[];
}
export type ProjectSort = 'best' | 'cheap' | 'pricey' | 'small' | 'big' | 'down';
/** The filters of a project list (the catalogue and Ask): the server answers one list for both. */
export interface ProjectFilters { pmin?: number; pmax?: number; amin?: number; amax?: number; dmax?: number; imax?: number; bed?: number }
export interface AskResults {
  chips: { key: string; value: string | Record<string, unknown> }[];
  dropped: string[];
  filters?: ProjectFilters;
  sort?: ProjectSort;
  total_projects: number;
  total_options?: number;
  /** The old name of total_options. */
  total_offers?: number;
  page: number;
  pages: number;
  per_page?: number;
  projects: ProjectCard[];
  total_incomplete?: number;
  incomplete_page?: number;
  incomplete_pages?: number;
  incomplete_projects?: ProjectCard[];
  /** Send back as `f` (with `log_id` as `sl`) on every later page, sort and filter: the question is then not read or logged again. */
  token?: string;
  log_id?: string | null;
  read?: { source: 'ai' | 'parser' | 'fallback' | 'link'; disagree: unknown[] };
  /** A short summary written from the results by code. */
  answer_line?: string;
}
export interface AskQuery extends ProjectFilters { q: string; page?: number; per?: number; sort?: ProjectSort; drop?: string[]; /** Only projects with unit details. */ units?: boolean; token?: string; logId?: string }
export type AskAction = 'filter' | 'sort' | 'chip_drop' | 'page' | 'open' | 'send'
export type ProjectImageRole = 'shared' | 'layout' | 'hidden'
export interface ProjectImage { id: string; url: string; role?: ProjectImageRole; kind?: string; mime?: string; match_status?: string | null; listing_ids?: string[] }
/** The catalogue list: filters are one place, features (all must match), one developer, bedrooms and a price ceiling. */
export interface CatalogueQuery { q?: string; page?: number; place?: string; features?: string[]; developer?: string; bed?: number; max?: number; archived?: boolean }
export interface CatalogueList { projects: { items: ProjectCard[]; total: number; pages: number; page?: number }; developers: { items: { id: string; name: string; name_en?: string | null; projects?: number }[] }; canEdit: boolean }
/** The catalogue search box: places and features (as the unit box) plus developers and projects. */
export type CatalogueBoxItem = BoxItem | { kind: 'developer'; id: string; label: string } | { kind: 'project'; id: string; label: string };
/** What a pasted launch message was read as (free, no AI). */
export interface ProjectRead {
  name: string | null;
  name_en: string | null;
  name_candidates: string[];
  developer: { id: string; name: string } | { global_id: string; name: string; new: true } | { name: string; new: true } | null;
  place: BoxPlace | null;
  features: { key: string; label: string }[];
  existing: { id: string; name: string } | null;
  fields: { area_acres?: number | null; delivery_raw?: string | null; delivery_year?: number | null; status?: string | null; price_from?: number | null; down_pct_min?: number | null; years_max?: number | null; discount_pct?: number | null; bedrooms?: number[]; property_types?: string[] };
  offers: unknown[];
  facts: unknown[];
  found: string[];
}
export type DeveloperPick = { id: string; name: string; name_en?: string | null } | { global_id: string; name: string; name_en?: string | null };
export interface SharedFile { filename: string; mime: string; base64?: string; text?: string }
export interface NotificationLogItem { id: number; kind: string; title: string; brokerName: string; channel: string; reason: string | null; status: string | null; createdAt: string; deliveredAt: string | null }
export interface NotificationLog { items: NotificationLogItem[]; page: number; more: boolean; people?: { id: string; name: string }[] }
export interface MarketPlace { area_id: string | null; name_ar: string | null; name_en: string | null; property_type: string; listing_type: string }
export interface MarketFunnelRow { month: string; leads: number; response_min: number | null; rates: Partial<Record<'contacted_pct' | 'viewing_pct' | 'deals_pct' | 'lost_pct', number | null>> | null }
export interface MarketData {
  placesN: number;
  marketFunnel: MarketFunnelRow[];
  agencyFunnel: MarketFunnelRow[];
  reports: {
    demand: (MarketPlace & { suppressed: boolean; searches: number | null; zero_result: number | null; zero_pct: number | null; supply: number | null; hot?: boolean })[];
    prices: (MarketPlace & { trend: { month: string; p25: number; p50: number; p75: number }[]; last: { p25: number; p50: number; p75: number } })[];
    closing: (MarketPlace & { sold: number; days: number | null; gap_pct: number | null })[];
    seasonality: { month: string; new_units: number | null; searches: number | null }[];
  };
}
export interface CatalogueUpdate { id: string; status: 'preview' | 'applied' | 'undone' | 'discarded'; action: string; input: string; title: string; lines: string[]; units: number; canUndo: boolean; createdAt: string; appliedAt: string | null; createdByName: string | null }
export interface PriceSheetSummary { new?: number; changed?: number; removed?: number; same?: number; invalid?: number; repeated?: number }
export interface PriceSheetList { pricesUpdatedAt: string | null; freshness: 'fresh' | 'stale' | 'none' | string; sheets: { id: string; fileName: string | null; status: 'preview' | 'applied' | 'discarded'; summary: PriceSheetSummary; createdAt: string; appliedAt: string | null; uploadedByName: string | null }[] }
export interface PriceSheetEntry { action: 'new' | 'changed' | 'removed' | 'same' | 'invalid' | 'repeated'; row: number | null; code: string | null; devCode: string | null; type: string | null; bedrooms: number | null; area: number | null; areaTo: number | null; price: number | null; priceFrom: boolean; perM2: number | null; oldPrice: number | null; sold: boolean; oldStatus: string | null; listingId: string | null; error: string | null }
export interface PriceSheetDetail { id: string; fileName: string | null; status: 'preview' | 'applied' | 'discarded'; source: string; summary: PriceSheetSummary; createdAt: string; entries: PriceSheetEntry[] }
export interface PhaseInput { id?: string; name: string; status: 'launching' | 'selling' | 'sold_out'; delivery_year?: string; delivery_quarter?: string }
export interface PlanInput { id?: string; phase_id?: string; name: string; down_payment_pct: string; years: string; frequency: string; discount_pct?: string; maintenance_pct?: string; maintenance_due?: string; maintenance_splits?: string; milestone_pct?: string[]; milestone_months?: string[]; milestone_label?: string[]; fee_label?: string[]; fee_amount?: string[] }
export interface ProjectDetail { project: Row; developer: Row | null; phases: Row[]; plans: Row[]; materials: Row[]; units: Row[]; facts?: Row[]; images?: ProjectImage[]; cover_url?: string | null; canEdit: boolean; /** The AI photo sort is on for this agency (platform and agency switches). */ photo_sort?: boolean }
/** Something shared into the app that waits for the broker to save it as a unit or a lead (own items only). */
/** kind: what the item most likely is, a suggestion only (missing on an older server). */
export interface ReviewListItem { id: string; source: string; text: string; kind?: 'unit' | 'lead' | 'unsure'; createdAt: string; photos: { key: string; url: string; thumb: string | null }[] }
export interface ClientRequest { id: string; summary: string; summary_en?: string; broker_name?: string; lead: { ref: string; name: string | null } | null; matches: number; alerts: boolean; fulfilled_at: string | null; created_at: string }
export interface ClientRequestsPage { items: ClientRequest[]; page: number; more?: boolean; pages?: number }
/** scope: owner/manager items are 'mine' (about the viewer) or 'agency'; missing means mine. */
/** followUpRef: the lead of an open follow-up reminder, for the Done / Postpone a day buttons (older servers send none). */
export interface InboxItem { id: string; kind: string; title: string; body: string; url: string | null; created_at: string; read: boolean; scope?: 'mine' | 'agency'; followUpRef?: string | null; targetViewingId?: string | null; targetEventId?: string | null; targetAt?: string | null; targetKind?: string | null; phone?: string | null }
export interface InboxPage { items: InboxItem[]; page: number; more: boolean; unread: number }
export interface OwnerRow { id: string; name: string | null; code: string | null; phones: string[]; /** The list carries only the last four digits ("••••1234"); the full number is on the owner page. */ phones_masked?: boolean; unit_count: number; flag: string | null; is_private: boolean; /** With the cold-call filter: each call row still waiting for its unit (one Create unit per row). */ pending_rows?: ColdCallPendingRow[] | null }
export interface ColdCallPendingRow { rowId: string; sheetId: string; sheetTitle: string; compound: string | null; unitFields: ColdCallUnitFields | null }
export interface OwnerUnit { code: string; compound: string | null; status: string; is_private: boolean }
export interface OwnerProfile extends OwnerRow { notes: string | null; canEdit: boolean; units: OwnerUnit[]; last_contacted_at?: string | null }
export interface OwnerEvent { kind: string; data: Record<string, unknown> | null; created_at: string; broker_name: string | null }
export interface OwnerRename { id: number; code: string; old_value: string | null; new_value: string; requested_by_name: string | null; created_at: string }
export interface AccessRequest { id: number; status: 'pending' | 'approved' | 'declined'; created_at: string; code: string; broker_name: string; decided_by_name: string | null }
export interface ActivityRow { id: string | number; at: string; who: string; text: string; device: string }
export type BrokerDiscipline = 'consistent' | 'lagging' | 'silent';
export interface DashboardBoardRow {
  id: string;
  name: string;
  avatarUrl?: string | null;
  avatarHidden?: boolean;
  active?: boolean;
  role?: string;
  telegramLinked?: boolean;
  leads: number;
  contacted: number;
  calls?: number;
  forward: number;
  viewings?: number;
  deals: number;
  /** EGP: the price of the deals counted in `deals`, each deal once. */
  value?: number;
  commission: number;
  /** EGP: commission past its due date on this broker's deals. */
  late?: number;
  units?: number;
  open?: number;
  responseMin?: number | null;
  updates?: number;
  updates48h?: number;
  activeDays?: number;
  lastUpdateAt?: string | null;
  noNextStep?: number;
  staleOpen?: number;
  missed?: number;
  onTimePct?: number | null;
  discipline?: BrokerDiscipline;
  /** crm_discipline rows: whether this person may nudge that broker, and the broker's id. */
  canNudgeBroker?: boolean;
  brokerId?: string;
  /** Which team the broker is in, when the whole agency is listed. Already localized. */
  teamLabel?: string;
}
export interface DashboardDisciplineSummary {
  consistent: number;
  lagging: number;
  silent: number;
  totalNoNextStep: number;
  totalMissed: number;
}
export interface UnitReport { id: string; listing_id: string; code: string; title: string | null; kind: 'price_change' | 'sold' | 'unavailable'; suggested_price: number | string | null; suggested_currency: string | null; note: string | null; report_count: number; reported_by_name: string }
export interface SmartAttentionItem {
  id: string;
  category: 'risk' | 'money' | 'team' | 'inventory' | 'marketing' | 'positive';
  severity: 'critical' | 'warning' | 'opportunity' | 'positive';
  priority: number;
  count: number | null;
  title: string;
  detail: string;
  actionLabel: string;
  action: { href: string | null; screen: string | null; params: Record<string, unknown> };
}
export interface SmartAttentionData {
  scope: 'agency' | 'team' | 'me';
  allClear: boolean;
  total: number;
  top: SmartAttentionItem[];
  items: SmartAttentionItem[];
}
export interface DashboardData {
  smartAttention?: SmartAttentionData;
  window?: { from: string; to: string };
  leadStages?: SearchHomeData['leadStages'];
  targetProgress?: SearchHomeData['targetProgress'];
  closings?: SearchHomeData['closings'];
  cash?: SearchHomeData['cash'];
  booked?: SearchHomeData['booked'];
  coldOutputs?: HomeColdOutputs | null;
  developer?: SearchHomeData['developer'];
  personalCommission?: SearchHomeData['booked'];
  team?: { id: string; name: string }[];
  teamLeads?: { id: string; name: string }[];
  mode?: ApiWorkspace['mode'];
  reports?: { sources: boolean; winLoss: boolean };
  days: number;
  weekly: number[];
  weeklyRanges?: { from: string; to: string; label?: string; partial?: boolean }[];
  trends?: { leads: number[]; previous: number[]; deals: number[]; commission: number[]; units: number[] };
  unassignedScope?: 'agency' | 'scope';
  sources: { source: string; n: number }[];
  pipeline: Record<string, number>;
  unassigned: number;
  waitingOver1h?: number;
  uncontacted: number;
  /** Overdue calls (follow-up kind call). */
  overdue: number;
  /** Overdue viewings: their own tile, same count as the leads list's overdue-viewings tab. */
  overdueViewings?: number;
  units: { active: number; stale: number };
  /** expected: commission still owed on signed deals, all time. */
  deals: { n: number; commission: number; expected?: number; value: number };
  commission?: DashboardCommission;
  leads: number;
  conversion?: { total: number; won: number; rate: number | null };
  /** The same counts for the period just before (same length), for the change on the top cards. */
  previous?: { leads: number; deals: number; commission: number };
  disciplineSummary?: DashboardDisciplineSummary;
  board: DashboardBoardRow[];
}
export type AssistantMode = 'auto' | 'resale' | 'primary' | 'reports';
export interface AssistantLink { label: string; screen: string; params?: Record<string, unknown> }
export type AssistantAction =
  | { kind: 'open_queue'; label: string; queue: string }
  | { kind: 'pivot_mode'; mode: AssistantMode; label: string }
  | { kind: 'change_search'; label: string; query?: string };
export type AssistantFeedbackReason = 'wrong' | 'not_asked' | 'other';
/** One group of Search shortcuts; `need` greys a question until the person has a client or a unit. */
export interface SearchShortcutGroup {
  id: string;
  title: { ar: string; en: string };
  command: boolean;
  helpUrl: string;
  items: { id: string; ar: string; en: string; need: 'client' | 'unit' | null; mode?: AssistantMode }[];
}
export interface SearchShortcutFavorite { id: string; name: string; alerts: boolean }
export interface SearchShortcutSuggestion { id: string; count: number; ar: string; en: string; query: { ar: string; en: string } }
export interface SearchShortcutsResponse {
  /** The mode each recent search ran in. */
  recentModes?: Record<string, AssistantMode>;
  groups: SearchShortcutGroup[];
  favorites?: SearchShortcutFavorite[];
  recent?: string[];
  suggested?: SearchShortcutSuggestion[];
}

export interface AssistantFeedback { q: string; lang: Lang; intent: string; route?: string; verdict: 'down'; reason: AssistantFeedbackReason }
export interface AssistantSuggestion { label: string; q: string }
export interface AssistantCardLink { screen: string; params?: Record<string, unknown> }
export type ViewingState = 'booked' | 'confirmed' | 'planned';
export type AssistantEvidenceFilter = {
  kind: 'deals' | 'created' | 'assigned' | 'open' | 'followed_up' | 'followed_up_leads' | 'response' | 'response_activity' | 'calls_made' | 'showings_done';
  ids: string[] | null;
  from?: string;
  to?: string;
};
export type AssistantEvidencePage = {
  items: { id: string; ref: string; name: string | null; at: string; status?: string; value?: string | number; commission?: string | number; minutes?: number }[];
  nextOffset: number | null;
};
export type AssistantCard =
  | {
      kind: 'stuck_leads';
      title?: string;
      /** The Leads list queue that returns exactly these leads; null when no list matches. */
      queue: string | null;
      total: number;
      /** Viewings card only: how the total splits. */
      split?: { booked: number; confirmed: number; planned: number };
      recommendedBrokers: { id: string; name: string; open: number; avatarUrl?: string | null }[];
      canAssign: boolean;
      canNudge: boolean;
      /** Every row is at the stage the headline names, so rows don't repeat it. */
      oneStage?: boolean;
      items: { ref: string; name: string | null; stage: string; version?: number; assignee: string | null; assigneeId: string | null; avatarUrl?: string | null; avatarHidden?: boolean; createdAt: string | null; attentionSince?: string | null; viewingState?: ViewingState; /** A call list: the time and result ("5:00 pm · no answer"), shown instead of the stage. */ when?: string; /** A second line under the name (the next step). */ note?: string; at?: string | null; action?: { kind: 'book_viewing'; ref: string; at: string }; lastAutoReminderAt?: string | null }[];
    }
  | { kind: 'client_matches'; title?: string; total: number; queue: null; items: { ref: string; name: string | null; brokerName: string | null; brokerId?: string | null; avatarUrl?: string | null; avatarHidden?: boolean; wants: string; matchCount: number }[] }
  | { kind: 'broker_scorecard'; broker: DashboardBoardRow }
  | { kind: 'broker_discipline'; summary: DashboardDisciplineSummary; rows: DashboardBoardRow[] }
  | { kind: 'metric_row'; title?: string; comparisonLabel?: string; items: { label: string; value: number | string; tone?: 'neutral' | 'ok' | 'warn' | 'critical'; unit?: string; evidence?: AssistantEvidenceFilter; /** Change (now minus the previous equal-length period), when the server has it. */ delta?: number | null; /** Whether that change is good news (a lower response time is). */ deltaGood?: boolean }[]; summary?: string; link?: AssistantCardLink }
  | { kind: 'bar_breakdown'; title: string; /** Owner priorities: the queue row this chart belongs inside. */ queue?: string; /** 'stages' = the Home stage chart; 'rows' = the same lines for counts that overlap. */ layout?: 'stages' | 'rows'; listingType?: 'sale' | 'rent'; rows: { key: string; label: string; count: number; valueLabel?: string; value?: number; commission?: number; spend?: number | null; won?: number; avatarUrl?: string | null; avatarHidden?: boolean; /** What this one bar opens, with the same filters as its number. */ link?: AssistantCardLink; /** A target: the bar fills towards it. */ goal?: number }[]; summary?: string; link?: AssistantCardLink }
  | { kind: 'trend'; title: string; points: { label: string; value: number }[]; direction: 'rising' | 'falling' | 'flat'; directionLabel: string; changePct: number | null; summary: string; link?: AssistantCardLink }
  | { kind: 'share'; title: string; total: number; parts: { key: string; label: string; value: number; pct: number }[]; summary: string; link?: AssistantCardLink }
  | { kind: 'price_range'; title: string; place: string | null; unit: 'EGP'; units: number; min: number; max: number; median: number; listingType?: 'sale' | 'rent'; bins: { from: number; to: number; count: number; label?: string; link?: AssistantCardLink }[]; budget?: { value: number; label: string }; summary: string; note?: string; noteLink?: AssistantCardLink & { label: string }; link?: AssistantCardLink }
  | { kind: 'compare'; title: string; columns: { code: string; title: string | null }[]; rows: { key: string; label: string; values: (string | null)[]; best: number | null }[]; summary: string; link?: AssistantCardLink }
  | { kind: 'disambiguate'; prompt?: string; options: { id: string; label: string; query: string }[] }
  | { kind: 'text_answer'; answer: string; dataDates: string | null; found: boolean; source: 'ai' | 'local'; logId?: string | null };
export interface AssistantUnderstood {
  job?: string;
  market?: 'resale' | 'primary' | null;
  brokerRole?: 'closer' | 'participant';
  appliedFilters: string[];
  exclusions?: string[];
  unsupportedFilters?: string[];
  /** What the unit search understood, as data (null = not asked); the app chips compare these with each unit. */
  filters?: {
    bedrooms: { min: number | null; max: number | null };
    propertyTypes: string[];
    finishing: string[];
    places: string[];
    price: { min: number | null; max: number | null };
    delivery: { ready: boolean | null; byYear: number | null };
  };
}
export interface AssistantContext {
  job: string;
  market?: 'resale' | 'primary' | null;
  brokerRole?: 'closer' | 'participant';
  brokerQuery?: string | null;
  closedOnly?: boolean;
  areaQuery?: string | null;
  maxPrice?: number | null;
  f?: string | null;
  originalQuery?: string;
  /** Codes of the top results of the last unit search; the server's "compare" reads them. */
  unitCodes?: string[];
  window?: { key: string; from: string; to: string; labelEn: string; labelAr: string } | null;
}
export interface AssistantQueryResponse {
  intent: string;
  actionId?: string;
  choices?: { id: string; label: string; role?: string | null; avatarUrl?: string | null }[];
  /** A confirm card: the server previews one write (lead update, or a helper command such as helper_call). */
  preview?: {
    kind: string; title?: string; name?: string; ref?: string; rows?: { label: string; value: string }[];
    confirm?: string; done?: string; next?: { label: string; q: string };
  };
  route?: string;
  /** With route 'clarify': 'units_or_clients' means the two suggestions are the two choices. */
  clarifyKind?: string;
  headline: string;
  windowLabel?: string;
  modeUsed?: AssistantMode;
  understood?: AssistantUnderstood;
  nextContext?: AssistantContext | null;
  cards: AssistantCard[];
  actions?: AssistantAction[];
  links?: AssistantLink[];
  aiUsed: boolean;
  units?: SearchResult;
  projects?: AskResults | null;
  suggestPrimary?: boolean;
  interpretation?: string;
  /** Follow-up questions the server proposes; each is sent as a new turn. */
  suggestions?: AssistantSuggestion[];
  /** 'agenda': draw Home's own day list instead of the cards. */
  widget?: 'agenda';
  /** Active / sold / archived counts for a unit search. */
  statusCounts?: StatusCounts;
}
export interface PriceRow { place: string; listing_type: 'sale' | 'rent'; units: number; median: number; low: number; high: number }
export interface WinLossGroup { key: string; name?: string; won: number; lost: number; rate: number | null; top: string | null }
export interface WinLossData { days: number; won: number; lost: number; rate: number | null; reasons: { key: string; n: number; pct: number }[]; brokers: WinLossGroup[]; sources: WinLossGroup[]; showings?: { key: ShowingReaction; n: number }[] }
export type Row = Record<string, unknown>;

export type SentLinkKind = 'unit' | 'compare' | 'offer';
export interface SentLinkFilters {
  kind?: SentLinkKind;
  unit?: string;
  leadRef?: string;
  focus?: string;
  q?: string;
  status?: string;
  days?: number;
  sort?: string;
  broker?: string;
  team?: string;
  channel?: string;
  page?: number;
}
export interface SentLinkRow extends Row {
  id?: string;
  kind?: SentLinkKind;
  codes?: string[];
  state?: 'active' | 'stopped' | 'expired';
  can_stop?: boolean;
  can_view_offer?: boolean;
  lead?: { name?: string | null; ref?: number | string | null; phone?: string | null; hidden?: boolean } | null;
}
export interface SentLinkPage {
  rows: SentLinkRow[];
  total: number;
  page: number;
  pages: number;
  summary?: { opened: number; stopped: number; sent7: number; opened48: number; never: number; repeat: number; total: number };
}

export interface DealsFilterOpts {
  bookedOnly?: boolean;
  shareOnly?: boolean;
  dealType?: "sale" | "rent";
  closingScope?: HomeScope;
  closedOnly?: boolean;
  from?: string;
  to?: string;
  brokerId?: string;
  brokerRole?: 'closer' | 'participant';
  market?: 'resale' | 'primary' | 'unknown';
  area?: string;
  /** The lead's source, as the source report names it ('—' = none). */
  source?: string;
  summary?: boolean;
}
export interface DealSummary {
  deals: number;
  volume: number;
  commissionTotal: number;
  brokerShareTotal: number | null;
  commissionBasis: 'deal_commission' | 'broker_share' | 'collected';
  brokerRole: 'closer' | 'participant';
  unknownMarketCount: number;
  unknownAreaCount: number;
  byMarket?: { market: string; deals: number; commissionTotal: number; volume: number }[];
  byArea?: { areaKey: string; areaLabel: string; deals: number; commissionTotal: number; volume: number }[];
}
export interface DealsData { summary?: { from: string; to: string; weeks: number[] }; dealSummary?: DealSummary; commissionFigure?: HomeMoneyFigure; items: (Row & { commissionFigure?: CommissionFigure; signed_at?: string | null; collected_at?: string | null; counted_at?: string | null })[]; more: boolean; totals: Row[]; statuses: string[] }
export interface CommissionDeveloperSummary {
  developerId: string;
  developerName: string;
  claimable: number;
  claimableCount: number;
  claimed: number;
  paid: number;
  outstanding: number;
  overdueCount: number;
  overdueAmount: number;
}
export interface CommissionsData {
  kind: string;
  period: string;
  items: Row[];
  total: number;
  totals: (Row & { claimable?: number; claimableCount?: number; overdue?: number; overdueAmount?: number; amount?: number; expected?: number; paid?: number; outstanding?: number }) | null;
  byDeveloper?: CommissionDeveloperSummary[];
  statuses: string[];
}
export interface DealMoneyData {
  canConfigure?: boolean;
  developerCommissionId?: string | null;
  balances: { id: string; currency: string; payer: string; commission_id?: string | null; agreed_minor: string; collected_minor: string; with_brokers_minor: string; outstanding_minor: string; external_minor: string; entry_count?: number; due_on?: string | null; remind_on: string | null }[];
  pending?: { id: string; balance_id: string; collector_name: string; remaining_minor: string }[];
  entries?: { id: string; balance_id: string; kind: 'collection' | 'broker_payout' | 'external_payout'; amount_minor: string; on_date: string }[];
  allocations?: { balance_id: string; broker_id: string; name: string; earn_minor?: string; eligible_minor?: string; paid_minor?: string; rate_pct?: string; exception_reason?: string | null; scheduled_on?: string | null }[];
  personal?: { id: string; currency: string; payer: string; earn_minor: string; eligible_minor: string; paid_minor: string; with_broker_minor: string; scheduled_on?: string | null; can_collect: boolean }[];
  teamSummary?: { ref: number; unit_code?: string | null; deal_type?: string | null; status: string; closed_at?: string | null; closing_broker_name?: string | null; team_share: number };
}
/** GET /commissions/money: what the office is owed, what came in during the period, what it owes each broker, and developer claims. Amounts are minor units per currency. */
export type MinorByCurrency = Record<string, string>;
export interface CommissionMoneyData {
  period: 'month' | 'week' | 'all'; at: string; prevAt: string | null; nextAt: string | null;
  totals: { owed: MinorByCurrency; collected: MinorByCurrency; brokers: MinorByCurrency; developers: MinorByCurrency };
  /** The EGP estimate of each total (minor units), or null when a rate is missing. */
  estimates: { owed: string | null; collected: string | null; brokers: string | null; developers: string | null };
  brokers: { brokerId: string; name: string; owed: MinorByCurrency }[];
  rows: { dealId: string; ref: number; client: string | null; unit: string | null; payer: string; currency: string; agreed_minor: string; collected_minor: string; outstanding_minor: string; due_on: string | null }[];
  more: boolean;
  canConfigure: boolean;
  current: CommissionNumbers & { view: CommissionView; deals: CommissionDeal[]; dealsTotal: number; page: number; pageSize: number };
}
/** The five commission numbers: came in during the period, still owed (all time), past its due date, waiting to be paid out, and what the office keeps. */
export type CommissionView = 'collected' | 'owed' | 'late' | 'payout' | 'office';
export interface CommissionNumbers {
  /** null: this person may not see that number (what the office keeps is for the agency owner). */
  summary: Record<CommissionView, MinorByCurrency | null>;
  /** EGP estimates in whole pounds. */
  estimates: Record<CommissionView, number | null>;
  counts: { owed: number; late: number; noDate: number };
  /** Brokers with no commission rate: they are counted as earning the whole commission. */
  noRate: { brokerId: string; name: string }[];
}
/** One deal behind a number, buyer and seller together. */
export interface CommissionDeal {
  dealId: string; ref: number; client: string | null; phone: string | null; unit: string | null; closer: string | null;
  total: MinorByCurrency; dueOn: string | null; daysLate: number; canReceive: boolean;
  parties: { payer: string; name: string | null; currency: string; balanceId: string | null; commissionId: string | null; agreed_minor: string; collected_minor: string; outstanding_minor: string; with_brokers_minor: string; due_on: string | null; daysLate: number }[];
  payees: { type: 'broker' | 'external'; brokerId?: string | null; name: string | null; minor: string; currency: string }[];
}
/** Which deals the money view shows; from and to are picked days, both included. */
export interface CommissionMoneyFilter { view?: CommissionView; broker?: string; team?: string; from?: string; to?: string; page?: number }
/** The dashboard's commission part: the numbers, the last 12 months (oldest first), team against team, and commission against ad spend. */
export interface DashboardCommission extends CommissionNumbers {
  months: { month: string; deals: number; commission: number; collected: number; owed: number }[];
  teams: { id: string; name: string; leads: number; responseMin: number | null; viewings: number; deals: number; commission: number; late: number }[];
  ads: { spend: number; leads: number; deals: number; commission: number; noCampaign: { leads: number }; campaigns: { id: string; name: string; spend: number; leads: number; deals: number; commission: number }[]; more: boolean } | null;
}
export interface SourcesData { month: string; since: string; until: string; rows: { source: string; leads: number; deals: number; commission: number }[]; totals: { leads: number; deals: number; commission: number } }
export type CampaignVerdict = 'scale' | 'keep' | 'watch' | 'stop' | 'new';
export interface Campaign { id: string; name: string; platform: string; start_date: string; end_date: string | null; cost_egp: number; note: string | null }
/** The form body for a campaign: cost is digits (EGP), dates are YYYY-MM-DD. */
export interface CampaignInput { name: string; platform: string; startDate: string; endDate: string; cost: string; note?: string }
export interface CampaignNumbers { spend: number; leads: number; deals: number; commission: number; perLead: number | null; perDeal: number | null; /** Missing on an older server. */ showings?: number; perShowing?: number | null }
export interface CampaignRow extends CampaignNumbers { id: string; name: string; platform: string; startDate: string; endDate: string | null; cost: number; verdict: CampaignVerdict }
export type CampaignInsight =
  | { kind: 'no_leads'; name: string; spend: number }
  | { kind: 'platform_gap'; cheap: string; dear: string; ratio: number }
  | { kind: 'spend_vs_leads'; platform: string; spendShare: number; leadShare: number }
  | { kind: 'no_campaign'; share: number };
export interface CampaignReport {
  range: { from: string; to: string };
  campaigns: CampaignRow[];
  byPlatform: (CampaignNumbers & { platform: string; spendShare: number; leadShare: number })[];
  totals: CampaignNumbers;
  previous: { range: { from: string; to: string }; totals: CampaignNumbers };
  series: { key: string; spend: number; leads: number; deals: number }[];
  insights: CampaignInsight[];
  noCampaign: { leads: number; deals: number; commission: number; showings?: number };
  noCampaignShare: number;
  platforms: string[];
  filters: { platforms: string[]; campaignIds: string[] };
}
export interface CampaignFilters { from?: string; to?: string; platforms?: string[]; campaignIds?: string[] }
export interface CampaignDetail { campaign: CampaignRow & { note: string | null }; leads: { ref: number; stage: string; day: string }[] }
export interface AskAnswer { answer: string; found: boolean; lang: Lang; dataDates: string | null; /** "local": the AI was off, out of credit or failed, and the answer is the line written from the data. */ source?: 'ai' | 'local'; log_id?: string | null }
export interface UnitImage { id: string; url: string; position: number }
export interface ApiViewing { /** 'call' is a follow-up call, listed only when asked for (calls); absent means a showing. */ kind?: 'showing' | 'call'; /** Who takes it (answer lists only). */ brokerName?: string | null; id: string; startsAt: string; place: string | null; status: string; proposedAt: string | null; clientNote: string | null; leadRef: string; leadName: string | null; unitCode: string | null }
/** A time the signed-in person already has: a booked showing or a call follow-up. */
export interface ApiSlot { at: string; kind: 'showing' | 'call'; leadRef: string; leadName: string | null }
/** One counted open of a client link: when, the device class, and which phone (1 = the first one seen). */
export interface LinkOpen { at: string; device: 'iphone' | 'android' | 'mac' | 'windows' | 'linux' | 'other'; visitor: number }
export interface SentLink { createdAt: string; unitCode: string; compound: string | null; opens: number; lastOpenedAt: string | null; recipientPhone: string | null; leadRef: string | null; leadName: string | null; note: string | null }
export interface ViewingSet { lead: ApiLead; viewing: { id: string; startsAt: string; place: string | null; status: string }; url: string; message: string; wa: string | null }
export interface LeadNextAction { code: string; tone: 'bad' | 'warn' | 'accent' | 'ok' | 'muted'; title: string; reason: string; action: 'call' | 'schedule_follow_up' | 'schedule_viewing' | 'record_outcome' | null; at: string | null }
export interface LeadDetail { lead: ApiLead; showingAt?: string | null; nextAction?: LeadNextAction | null; timeline: LeadEvent[]; canClaim?: boolean; canCollaborate?: boolean; canWork?: boolean; canAssign?: boolean }
export type SecretDetailsScope = 'restricted' | 'all';
export type OwnerAlertSeverity = 'low' | 'medium' | 'high';
export interface OwnerAlerts { minSeverity: OwnerAlertSeverity; categories: { id: string; severity: OwnerAlertSeverity; label: { ar: string; en: string }; on: boolean }[] }
export interface AppSettingsSwitches {
  brokersMayWrite?: boolean;
  dataEntryOwners?: boolean;
  brokersSeeAllLeads?: boolean;
  brokersWorkSharedLeads?: boolean;
  brokersEditColleagueUnits?: boolean;
  dataEntryColdCallManage?: boolean;
  dataEntryColdCallUpload?: boolean;
  dataEntryColdCallAssign?: boolean;
}
export type ColdCallSheetKind = 'leads' | 'owners' | 'mixed';
export type ColdCallStatus = 'unworked' | 'no_answer' | 'call_back' | 'not_interested' | 'wrong_number' | 'existing_lead' | 'converted' | 'need_unit' | 'unit_collected' | 'do_not_contact' | 'removed';
export interface ColdCallSheet {
  id: string;
  title: string;
  source_label: string;
  sheet_kind?: ColdCallSheetKind;
  status: 'active' | 'archived';
  total_rows: number;
  version: number;
  visible_rows?: number;
  unworked_count?: number;
  converted_count?: number;
  need_unit_count?: number;
  unit_collected_count?: number;
  canManage?: boolean;
}
export interface ColdCallOwnerMatch {
  exists: true;
  isVip: boolean;
  ownerId?: string;
  code?: string;
  name?: string | null;
}
/** Property details read from the import sheet (never names, phones or notes). */
export interface ColdCallUnitFields { property_type?: string; area_value?: number; bedrooms?: number; price_value?: number; currency?: 'USD' | 'EUR' }
export interface ColdCallUnitPrefill {
  rowId: string;
  sheetId: string;
  ownerId: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  compound: string | null;
  /** The safe property summary when asked for (older servers sent scrubbed call notes). */
  notes: string | null;
  unitFields?: ColdCallUnitFields | null;
  summary?: string | null;
  /** The row's unit was already saved: open it instead of creating another. */
  listingCode?: string | null;
  isVipMasked: boolean;
}
export interface ColdCallRemovalRequest {
  id: string;
  row_id: string;
  run_id: string | null;
  slot: 1 | 2;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  decided_at: string | null;
  requested_by_name: string | null;
  decided_by_name: string | null;
  row_num: number;
  name: string | null;
  /** Only while pending: the number the approval removes. */
  phone: string | null;
  has_alternate: boolean;
  cancelsCallback: boolean;
  pendingUnit: boolean;
}
export interface ColdCallBlockedNumber { phone_e164: string; created_at: string; created_by_name: string | null }
export interface ColdCallRow {
  id: string;
  /** The row's own sheet kind; absent on older servers. */
  sheet_kind?: 'leads' | 'owners' | 'mixed';
  sheet_id: string;
  row_num: number;
  name: string | null;
  /** Null only on a row whose number was removed (status 'removed'). */
  phone_e164: string | null;
  phone2_e164: string | null;
  area_or_compound: string | null;
  unit_fields?: ColdCallUnitFields | null;
  notes: string | null;
  assigned_broker_id: string | null;
  assignee_name: string | null;
  assignee_avatar_url?: string | null;
  assignee_avatar_hidden?: boolean;
  status: ColdCallStatus;
  callback_at: string | null;
  last_called_at: string | null;
  converted_at: string | null;
  converted_lead_id?: string | null;
  converted_lead_ref?: string | null;
  converted_owner_id?: string | null;
  collected_listing_id?: string | null;
  /** Which number to dial now (1 = phone_e164, 2 = phone2_e164); null when no number is callable. Absent on older servers. */
  call_slot?: 1 | 2 | null;
  call_phone?: string | null;
  phone1_wrong?: boolean;
  phone2_wrong?: boolean;
  no_answer_count?: number;
  version: number;
  crossSheet: { count: number; lastStatus: ColdCallStatus; sheets?: string[] } | null;
  ownerMatch?: ColdCallOwnerMatch | null;
  canWork: boolean;
  canAssign: boolean;
}
export interface ColdCallRun {
  id: string;
  campaign_id: string;
  campaign_name: string;
  outcomes?: { kind: string; caller_id: string | null; caller_name: string | null; count: number }[];
  started_at: string;
  closed_at: string | null;
}

export interface ColdCallSheetPage {
  sheet: ColdCallSheet;
  rows: ColdCallRow[];
  counts: Record<string, number>;
  total: number;
  more: boolean;
  brokers: { id: string; name: string; role: string }[];
  canRoundRobin: boolean;
  isDataEntry: boolean;
}
export interface LeadFiltersOptions {
  sources: string[];
  creators: { id: string; name: string; role: string }[];
}
/** assignTo: the broker id to give the lead to; null leaves it unassigned. Managers only; the server ignores it otherwise. */
/** bedrooms_min/max: rooms from 1 up (a studio is 1; there is no 0), as the website's request form. */
export type LeadRequestCriteria = { place?: string; type?: string; types?: string[]; budget?: string; currency?: string; bedrooms_min?: string; bedrooms_max?: string };
export interface NewLead { /** The review list item this lead was made from: saving takes it off the list. */ reviewItem?: string; requestCriteria?: LeadRequestCriteria; phone1: string; phone2?: string; phone3?: string; name?: string; kind?: ApiLead['kind']; notes?: string; lawfulBasis?: 'client_request' | 'consent' | 'existing_client'; assignTo?: string | null; allowErased?: boolean; /** One of the running campaigns (GET /campaigns/pick); empty = the server picks by platform. */ campaignId?: string }
/** The fields of the add-unit form use the website form's names (strings, features as an array). */
/** One entry of the place suggestion list: a compound (or its other name), an area, or a sub-zone. area_id and subzone_id are what a unit stores when it is picked. */
export interface PlaceSuggestion { kind: 'compound' | 'area' | 'subzone'; id: string; name_en: string | null; name_ar: string | null; path: string; via: 'name' | 'alias' | 'alike'; area_id: string | null; subzone_id: string | null }
/** zones (a compound's extra areas) and features (the dictionary) came with the unit box: a list saved before them has neither. */
export interface PlaceList { version: string; places: import('./placeMatch').ListPlace[]; areas: import('./placeMatch').ListArea[]; zones?: import('./placeMatch').ListZone[]; features?: import('./placeMatch').ListFeature[] }
export type PlaceListReply = PlaceList | { version: string; unchanged: true };
export type UnitFields = Record<string, string | string[] | boolean | undefined>;
/** The unit box (docs/plans/unified-unit-box.md): a place (its parents and zones are shown under the box) or a feature. */
/** A compound's phase (Madinaty B10): a sub-zone the unit can be filed under. `selected` = the one already picked. */
export interface BoxPhase { id: string; label: string; selected: boolean }
export interface BoxPlace extends PlaceSuggestion { label: string; zones: string[]; phases?: BoxPhase[]; phasesBase?: string }
export interface BoxFeature { kind: 'feature'; key: string; label: string }
export type BoxItem = BoxPlace | BoxFeature;
export interface BoxResolve { place: BoxPlace | null; features: { key: string; label: string }[]; /** Drop-down values the message states (older servers send none). */ furnishing?: string | null; finishing?: string | null }
export interface UnitChange { field: string; ar: string; en: string; from: string; to: string; from_ar?: string; from_en?: string; to_ar?: string; to_en?: string }
export interface ReviewResult { ok: boolean; blockers: { field: string; label: string }[]; warnings: { field: string; text: string }[]; duplicate: string | null; /** Edit only: the main fields that would change. */ changes?: UnitChange[] }
export interface FirebaseClientConfig { apiKey: string; appId: string; projectId: string; messagingSenderId: string }
export interface RevenueCatPublicKeys { ios?: string; android?: string }
export interface AppConfig {
  minAppVersion: string;
  /** Leads one "distribute evenly" press moves (the server caps it; the Home sheet shows this number). */
  distributeBatch?: number;
  storeUrl: { android: string | null; ios: string | null };
  /** The phone's public Firebase identifiers; null until the server has them. Alerts and crash reports stay off without them. */
  firebase?: { android?: FirebaseClientConfig; ios?: FirebaseClientConfig } | null;
  /** Public RevenueCat SDK keys per OS (never secrets); null/absent disables in-app purchase UI gracefully. */
  revenueCat?: RevenueCatPublicKeys | null;
}
/** key: set once the photo is stored (direct upload); pct: upload progress 0 to 100; failed: the upload stopped and can be retried. */
export interface UploadFile { uri: string; name: string; type: string; key?: string; pct?: number; failed?: boolean; /** Picked but not one of the 15 kept: never uploaded or saved. */ notKept?: boolean }
/** One code of a WhatsApp post: an update of a unit the person may change, a free code, or a unit they may not change (nothing else shown). */
export type CodeState = { state: 'update'; code: string; photos: number; status: string } | { state: 'new' } | { state: 'taken' };
export interface CodeCheck { codes: Record<string, CodeState>; max_photos: number; /** AI credits one post may cost. */ ai_cost: number }
/** One chat post read by the rules (no AI): the add-unit form's fields, and the mandatory ones still missing (listing_type, property_type, compound, price_value, area_value, bedrooms, owner_phone). */
export interface ChatRead { posts: { fields: UnitFields; missing: string[] }[] }
/** What one chat post would do to the agency's inventory (the server's chat planner: nothing is written). */
export type ChatPlanKind = 'new' | 'update' | 'unchanged' | 'other_unit' | 'older' | 'invalid' | 'forbidden';
export interface ChatPlanChange { field: string; from: string; to: string; from_ar: string; from_en: string; to_ar: string; to_en: string }
export interface ChatPlanPost {
  id: string | number | null;
  kind: ChatPlanKind;
  code: string | null;
  existing: { code: string; version: number; updated_at: string | null } | null;
  changes: ChatPlanChange[];
  /** The add-unit form keys an update changes (never market, readiness, features, notes, owner phone or code). */
  patch: UnitFields;
  /** The post's note, to be appended to the stored notes. */
  notes_append?: string;
  /** kind 'new': the unit as the form would hold it. */
  fields?: UnitFields;
  errors: string[];
}
export interface ChatPlanInput { id: string; fields: UnitFields; text: string; at?: string }
export type ChatDecisionOutcome = 'saved' | 'discarded' | 'unchanged';
export interface ChatDecisions { decisions: Record<string, { outcome: ChatDecisionOutcome; at: string }>; last_import_at: string | null }
export interface PhotoUploadLink { key: string; upload_url: string; thumb_key: string; thumb_upload_url: string | null }
export interface SearchAsk { terms: string[]; numbers?: unknown[]; aiDown?: boolean; withoutTotal: number }
export interface SearchResult {
  status: 'results' | 'none' | 'ask' | 'small_talk' | 'listing' | 'other';
  /** parser | ai | fallback (the AI could not answer: aiError says why, e.g. PLAN_QUOTA_EXCEEDED). */
  source: string;
  aiError?: string | null;
  total: number;
  items: ApiUnitListItem[];
  unitStatus?: UnitStatus;
  counts?: StatusCounts;
  offset?: number;
  limit?: number;
  relaxed?: boolean;
  ignoredTerms?: string[];
  /** Spellings the server guessed ("Couldn't find X, showing Y"), and what the filters cannot say ("near the mall"). */
  guesses?: { typed: string; as: string }[];
  unapplied?: string[];
  /** The search's filters as a token the server can save (saved searches). */
  f?: string | null;
  /** What the server understood, in the broker's language (e.g. "شقة · بيع أو إيجار · هايد بارك"). */
  reading?: string;
  marketLock?: 'resale' | 'primary' | null;
  sort?: string | null;
  ask?: SearchAsk;
}
export interface VoiceFile { uri: string; name: string; type: string }
export interface UnitsPage { total: number; counts: StatusCounts; limit: number; offset: number; items: ApiUnitListItem[] }
export interface MapPin {
  id: string;
  n: number;
  name: string;
  name_ar: string | null;
  name_en: string | null;
  developer: string | null;
  district: string | null;
  lat: number;
  lng: number;
}
export interface MapFilters {
  type?: 'sale' | 'rent';
  rooms?: number;
  ptype?: string;
  fin?: string;
  furn?: string;
  pmin?: number;
  pmax?: number;
}
export interface MapData {
  tilesUrl: string | null;
  pins: MapPin[];
  total: number;
  unmapped: number;
  facets: { types?: string[]; rooms?: number[] };
}
export interface MapUnit {
  code: string;
  title: string | null;
  propertyType: string | null;
  listingType: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  area: number | null;
  price: number | null;
  priceText: string | null;
  currency?: string | null;
  rentPeriod?: 'monthly' | 'yearly' | string | null;
  photo?: string | null;
  thumb?: string | null;
}
export interface MapUnits {
  place: { id: string; name_en: string | null; name_ar: string | null };
  items: MapUnit[];
}

export interface UnitsQuery {
  /** The manager dashboard's "units to confirm" list, for one broker or team. */
  dashboard?: 'review';
  broker?: string;
  team?: string;
  addedFrom?: string;
  addedTo?: string;
  missingPhotos?: boolean;
  status?: 'active' | 'sold' | 'archived';
  q?: string;
  compound?: string;
  type?: string;
  deal?: string;
  mine?: boolean;
  staleDays?: number;
  /** Units nobody has confirmed for 21 days (Today's "units to check"). */
  old?: boolean;
  bedrooms?: number;
  furnishing?: string;
  finishing?: string;
  /** Price from / to (EGP). */
  pmin?: number;
  pmax?: number;
  limit?: number;
  offset?: number;
}

/** Ad Studio (server `services/adPrepare.js`): the text is built on the server, so the web and the app say the same thing. */
export type AdPlatform = 'facebook' | 'instagram' | 'whatsapp' | 'dubizzle' | 'portal';
export type AdLang = 'ar' | 'en' | 'both';
export type AdPrice = 'show' | 'request' | 'down';
export type AdContact = 'me' | 'whatsapp' | 'agency' | 'none';
export interface AdOptions { platform: AdPlatform; lang: AdLang; price: AdPrice; contact: AdContact; logo: boolean; hooks: string[] }
/** A marked part of a text (`start`..`end` are positions in that text): something that looks private or risky. A hint, never a block. */
export interface AdWarning { kind: string; start: number; end: number }
export interface UnitAd {
  text: string;
  /** Posts: one part with no title. Listings (Dubizzle / portals): one part per language, with a title. */
  parts: { lang: Lang; title: string | null; text: string }[];
  format: 'post' | 'listing';
  hashtags: string[];
  options: AdOptions;
  hooks: { key: string; ar: string; en: string }[];
  warnings: AdWarning[];
  /** `url` is a path under the server (`/api/v1/units/…/ad/photos/…`) that needs the bearer token. */
  photos: { id: string; url: string }[];
  hasLogo: boolean;
  maxPhotos: number;
  fit: 'original' | 'square' | 'portrait' | 'landscape';
  canEditAgency: boolean;
  compoundPlaceId: string | null;
}
export type AdCompoundFilter = 'ours' | 'custom' | 'missing' | 'all';
export interface AdCompoundRow { place_id: string; name_en: string | null; name_ar: string | null; district_en: string | null; district_ar: string | null; ad_ready: boolean; units: number; own: boolean; updated: boolean }
export interface AdCompoundsPage { items: AdCompoundRow[]; page: number; pages: number; total: number; filter: AdCompoundFilter }
export interface AdCompoundTexts { short_ar: string | null; short_en: string | null; long_ar: string | null; long_en: string | null }
export interface AdCompoundDetail {
  library: AdCompoundTexts & { place_id: string; name_en: string | null; name_ar: string | null; developer: string | null; developer_ar: string | null; district_en: string | null; district_ar: string | null; hashtags: string[]; ad_ready: boolean; version: number; updated_at: string | null; in_library: boolean };
  own: (AdCompoundTexts & { hashtags: string[]; based_on_version: number | null; review: string | null; updated_at: string | null }) | null;
  libraryUpdated: boolean;
  sampleUnit: string | null;
}
export type AdTextKey = 'intro_ar' | 'intro_en' | 'outro_ar' | 'outro_en' | 'bio_ar' | 'bio_en' | 'about_ar' | 'about_en';
export type AdLogoPosition = 'tl' | 'tr' | 'bl' | 'br' | 'center';
export type AdLogoSize = 's' | 'm' | 'l';
export interface AdSettings {
  blocks: { key: string; on: boolean }[];
  fixedBlocks: string[];
  texts: Record<AdTextKey, string | null>;
  limits: Record<AdTextKey, number>;
  hashtags: string[];
  /** `opacity` is 0..1 here; saving and the preview take 30–100 (percent). */
  logo: { position: AdLogoPosition; size: AdLogoSize; opacity: number };
  hasLogo: boolean;
  /** Changes with the logo and its settings (newer servers): put on the preview address so no old picture is shown. */
  logoVersion?: string;
  /** The agency owner (newer servers). */
  canUploadLogo?: boolean;
}
export type AdFieldWarnings = Record<string, AdWarning[]>;

/** A failed call: `status` is the HTTP status (0 when the phone could not reach the server), `code` the API's error code. */
/** One side of a merge preview (server services/leadMerge.js previewFields). */
export interface LeadMergeSide {
  ref: string; version: number; name: string | null; stage: LeadStage;
  assignedBrokerId: string | null; assignedBrokerName: string | null;
  followUpOpen: boolean; followUpKind: 'call' | 'viewing' | null; followUpNote: string | null; nextFollowUpAt: string | null; phones: string[];
}
export interface LeadMergePreview { keep: LeadMergeSide; drop: LeadMergeSide; conflicts: ('stage' | 'assignee' | 'follow_up' | 'phones_overflow')[]; warnings: string[] }

export class ApiClientError extends Error {
  status: number;
  code: string;
  retryAfterSec: number | null;
  /** The rest of the error body (e.g. `access` on a hidden contact, `blockers` on an incomplete save). */
  extra: Record<string, unknown>;
  constructor(status: number, code: string, retryAfterSec: number | null = null, extra: Record<string, unknown> = {}) {
    super(`${status} ${code}`);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
    this.extra = extra;
  }
}

// ---- Plan, expiry ladder and plan guard (server: lib/planGuard.js, services/billing.js, domain/plans.js) ----

/** Where the agency is on the plan ladder. `grace`, `readonly` and `blocked` are the lapsed steps (paid: grace -> read-only -> blocked; trial: read-only -> blocked). */
export type PlanSource = 'pilot' | 'paid' | 'trial' | 'free' | 'grace' | 'readonly' | 'blocked';
export type PlanLapsedSource = 'grace' | 'readonly' | 'blocked';
export const isPlanLapsed = (s: unknown): s is PlanLapsedSource => s === 'grace' || s === 'readonly' || s === 'blocked';

/** A plan as the server sends it. `prices` is the price in EGP per period in months ({ 1: 199, 6: 1075, 12: 1990 }); a period missing from it is not sold. No VAT. */
export interface PlanDef {
  id: string;
  name: [string, string];
  priceEgp: number;
  seats: number;
  units: number;
  credits: number;
  prices: Record<string, number>;
}
/** The trial: 14 days, 1 seat, 50 units, 80 AI credits in all (never sold). */
export const TRIAL_PLAN = { days: 14, seats: 1, units: 50, credits: 80 } as const;
/** A unit cap of this size or more means "unlimited". */
export const UNLIMITED_UNITS = 1000000;
/** The unit meter warns from this share of the cap (the server's 85% soft warning). */
export const UNIT_WARN_PCT = 85;

/** The ladder info of an agency whose period ended (null while the plan is current). Dates are ISO strings. */
export interface PlanLadder {
  kind: 'short' | 'long' | 'trial' | null;
  end: string | null;
  readonlyStarts: string | null;
  blockedStarts: string | null;
  paused?: boolean;
}
export type StoreProvider = 'app_store' | 'play_store';
export type StoreSubStatus = 'active' | 'grace' | 'cancelled' | 'paused' | 'billing_issue' | 'expired' | 'refunded';
export interface StoreSubscriptionState {
  eligible: boolean;
  webPaidActive: boolean;
  provider: StoreProvider | null;
  status: StoreSubStatus | null;
  autoRenew: boolean;
  expiresAt: string | null;
  billingIssue: boolean;
  managementUrl: string | null;
  sandbox: boolean;
}
export interface IapSyncResult {
  ok: true;
  synced: boolean;
  active: boolean;
  sandbox: boolean;
  status: StoreSubStatus | null;
  allowance: PlanAllowance;
}
export interface PlanMeter { used: number; limit: number }
/** What GET /usage and GET /plan return as `allowance`. Seats and units limits already include the extra seats; `extraSeats` is informational only. */
export interface PlanAllowance {
  plan: PlanDef;
  source: PlanSource;
  until: string | null;
  ladder: PlanLadder | null;
  credits: { used: number; limit: number; plan: number; bundles: number; grants: number };
  seats: PlanMeter;
  units: PlanMeter;
  extraSeats?: number;
  canPay?: boolean;
  canBuyCredits?: boolean;
  managerCanRenewPlan?: boolean;
  managerCanBuyCredits?: boolean;
  store?: StoreSubscriptionState | null;
}

/** The plan guard's 402 codes on the app API. */
export type PlanLockCode = 'plan_readonly' | 'plan_blocked';
/** The 422 error codes of POST /plan/pay. Upgrade kinds: same_plan, downgrade, upgrade_pending, lapsed, not_paid; RULES-01: period_switch, upgrade_required. */
export type PlanPayErrorCode = 'plan' | 'forbidden' | 'too_many' | 'amount' | 'same_plan' | 'downgrade' | 'period_switch' | 'upgrade_required' | 'upgrade_pending' | 'lapsed' | 'not_paid' | 'not_allowed' | 'upgrade_stale';
export const PLAN_PAY_ERRORS: readonly PlanPayErrorCode[] = ['plan', 'forbidden', 'too_many', 'amount', 'same_plan', 'downgrade', 'period_switch', 'upgrade_required', 'upgrade_pending', 'lapsed', 'not_paid', 'not_allowed', 'upgrade_stale'];
export const isPlanPayError = (c: unknown): c is PlanPayErrorCode => typeof c === 'string' && (PLAN_PAY_ERRORS as readonly string[]).includes(c);
export type PlanPayBody = { kind: 'plan' | 'upgrade' | 'credit_bundle'; plan?: string; months?: number; bundle?: string };
export type PaymentChoice = PlanPayBody & { name: [string, string]; amount: number };

/** The per-month equivalent of a period price, rounded (6 months for 1,075 is 179 a month). */
export const perMonthPrice = (price: number, months: number): number => Math.round(price / Math.max(1, months));
/** The periods (months, ascending) a plan is sold for. */
export const planPeriods = (plan: Pick<PlanDef, 'prices'> | null | undefined): number[] => Object.keys(plan?.prices ?? {}).map(Number).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);

/** A call refused by the plan guard: the agency's plan period ended (402 `plan_readonly`, or `plan_blocked` when the account is stopped). `serverMessage` is the server's own text. */
export class PlanLockedError extends ApiClientError {
  phase: 'readonly' | 'blocked';
  serverMessage: string;
  constructor(code: PlanLockCode, extra: Record<string, unknown> = {}) {
    super(402, code, null, extra);
    this.name = 'PlanLockedError';
    this.phase = code === 'plan_blocked' ? 'blocked' : 'readonly';
    this.serverMessage = typeof extra.message === 'string' ? extra.message : '';
  }
}
export const isPlanLocked = (e: unknown): e is PlanLockedError => e instanceof PlanLockedError;

// ---- Payment offers (server: services/paymentOffers.js) ----

export type PaymentOfferStatus = 'needs_approval' | 'ready' | 'declined' | 'revoked';
export type PaymentOfferReason = 'down_payment' | 'years' | 'discount' | 'frequency' | 'price' | 'maintenance' | 'terms';
export interface PaymentFeeChoice { key: string; label: string; amount: number; due?: FeeDue; currency?: string }
/** delivery_months: the plan's own (a later phase delivers later). fees: the keys of the plan's own extra fees. */
export interface PaymentSourcePlan { key: string; name: string; phase?: string | null; approved: boolean; delivery_months?: number | null; fees?: string[]; plan: PaymentPlanInput }
export interface PaymentRules { min_down_payment_pct?: number | null; max_years?: number | null; max_discount_pct?: number | null; frequencies?: string[] | null; maintenance_pct?: number | null; maintenance_due?: MaintenanceDue | null }
export interface PaymentUnitRef { code: string; title: string | null; price: number | null; currency?: string | null }
export interface PaymentUnitType { type: string; rooms: number | null; count: number; from: number | null; area_min: number | null; area_max: number | null }
/** What the calculator needs for one unit or project: enough to work with no signal once loaded. */
export interface PaymentSource {
  kind: 'unit' | 'project';
  /** resale: the unit's fixed plan. found: numbers written in its description that its fields lack. */
  unit?: PaymentUnitRef & { property_type?: string | null; resale: (PaymentResale & { paid?: number | null }) | null; found?: PaymentResaleFound };
  project?: { id: string; name: string };
  delivery_months: number | null; start: string; price_date: string | null;
  plans: PaymentSourcePlan[]; rules: PaymentRules; fees: PaymentFeeChoice[];
  units?: PaymentUnitRef[]; types?: PaymentUnitType[];
  currency?: string; can_approve: boolean; disclaimer: string; disclaimer_short: string;
}
export interface PaymentResaleFound { paid?: number; remaining?: number; installment?: number; frequency?: PaymentFrequency }
/** key: the approved plan chosen, so the server dates it by that plan's delivery. */
export interface PaymentOptionRequest { key?: string; title?: string; plan: PaymentPlanInput; fees: string[]; resale?: PaymentResale }
export interface PaymentOfferRequest { unit?: string; project?: string; price?: number; options: PaymentOptionRequest[]; lead?: string; to?: string; client_name?: string; lang: Lang }
export interface PaymentOfferOption { title?: string; input: PaymentInput; result: PaymentResult }
export interface PaymentOffer {
  id: string; kind: 'unit' | 'project'; status: PaymentOfferStatus; reasons: PaymentOfferReason[];
  title: string | null; code: string | null; project_id: string | null;
  lead: { ref: string; name: string | null } | null; client_name: string | null;
  lang: Lang; price: number; currency: string; price_date: string | null;
  options: PaymentOfferOption[];
  /** Added when sending; lines are ready to show. */
  commission?: { pct?: number; amount?: number; currency?: string } | null; commission_lines?: string[]; opens: number; pdfs: number; showings: number;
  first_opened_at: string | null; last_opened_at: string | null; sent_at: string | null; created_at: string;
  by: string | null; mine: boolean; can_decide: boolean; can_send: boolean;
  price_changed: { now: number } | null; decline_note: string | null; disclaimer: string;
}
export interface PaymentOfferFilters { lead?: string; unit?: string; project?: string; status?: PaymentOfferStatus; page?: number }
export interface BudgetFitQuery { down: number; installment: number; frequency?: PaymentFrequency; years?: number; project?: string; type?: string; lead?: string; page?: number }
export interface BudgetFitCard {
  code: string; title: string | null; price: number; currency: string; option: { title: string | null; plan?: PaymentPlanInput; resale?: PaymentResale };
  result: { down: number; installment: number; monthly: number; installments: number; first12: PaymentResult['first12'] };
  over: { down: number; monthly: number } | null;
}
/** total counts both lists; a page of 20 runs through fits, then near. */
export interface BudgetFitResults { fits: BudgetFitCard[]; near: BudgetFitCard[]; total: number; page: number }

export interface ApiClientOptions {
  baseUrl: string;
  getToken: () => string | null;
  voiceTokenFor?: (text: string) => string | undefined;
  /** Called when the server says the session is over (HTTP 401 on a call that sent a token). */
  onUnauthorized?: () => void;
  /** Called when the plan guard refuses a call (402 plan_readonly / plan_blocked), just before the call rejects with a PlanLockedError. The app shows its pay / ask-your-manager sheet from here. */
  onPlanLocked?: (e: PlanLockedError) => void;
  /** Sent with every call (the app's platform and version), so the server's failure log can tell the phones apart. */
  headers?: Record<string, string> | (() => Record<string, string>);
  /** The call was refused because someone is looking around the sample office, which changes nothing. */
  onSampleView?: (path: string, message: string) => void;
  /** Called before a write (POST or PUT); the function it returns is called when the call ends. The app uses it to lock the screen while a write runs (busy rule). Return nothing to skip. */
  onWrite?: (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string) => (() => void) | void;
  fetchImpl?: typeof fetch;
}

export function createApiClient(opts: ApiClientOptions) {
  const doFetch = opts.fetchImpl ?? fetch;

  async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, query?: Record<string, string | number | boolean | string[] | undefined>, signal?: AbortSignal): Promise<T> {
    const end = method === 'GET' ? undefined : opts.onWrite?.(method, path);
    try {
      return await send<T>(method, path, body, query, signal);
    } finally {
      if (end) end();
    }
  }

  async function send<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, query?: Record<string, string | number | boolean | string[] | undefined>, signal?: AbortSignal): Promise<T> {
    // An array repeats the key (f=roof&f=garden), as the server reads it.
    const qs = query
      ? Object.entries(query)
          .filter(([, v]) => v !== undefined && v !== '' && v !== false)
          .flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x) => `${encodeURIComponent(k)}=${encodeURIComponent(x === true ? '1' : String(x))}`))
          .join('&')
      : '';
    const token = opts.getToken();
    const headers: Record<string, string> = { Accept: 'application/json', ...(typeof opts.headers === 'function' ? opts.headers() : opts.headers ?? {}) };
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    // Every load, and a JSON write with no caller signal, gets a 30 s limit (built by hand: AbortSignal.timeout and .any are not in every Hermes). Uploads (FormData) are left alone: a slow photo upload must not be cut.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sig = signal;
    if (method === 'GET' || (!sig && !isForm)) {
      const ctl = new AbortController();
      timer = setTimeout(() => ctl.abort(), 30_000);
      if (signal?.aborted) ctl.abort();
      else signal?.addEventListener('abort', () => ctl.abort());
      sig = ctl.signal;
    }
    let res: Response;
    try {
      res = await doFetch(`${opts.baseUrl}/api/v1${path}${qs ? `?${qs}` : ''}`, { method, headers, signal: sig, body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body) });
    } catch (e) {
      // A cancelled query (the caller's signal) is not a network failure: rethrow so the query is just dropped.
      if (signal?.aborted) throw e;
      throw new ApiClientError(0, 'network');
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;
    let code = 'error';
    let extra: Record<string, unknown> = {};
    try {
      extra = (await res.json()) as Record<string, unknown>;
      code = (typeof extra.error === 'string' && extra.error) || code;
    } catch {
      /* not JSON */
    }
    // Only the session that sent this request is signed out; a late 401 must not end a newer sign-in.
    if (res.status === 401 && token && opts.getToken() === token) opts.onUnauthorized?.();
    if (res.status === 402 && (code === 'plan_readonly' || code === 'plan_blocked')) {
      const locked = new PlanLockedError(code, extra);
      if (opts.getToken() === token) opts.onPlanLocked?.(locked);
      throw locked;
    }
    if (code === 'sample_view' && method !== 'GET') opts.onSampleView?.(path, String(extra.message ?? ''));
    const retry = Number(res.headers.get('retry-after'));
    throw new ApiClientError(res.status, code, Number.isFinite(retry) && retry > 0 ? retry : null, extra);
  }

  /** `{ voiceToken }` when these words are exactly a voice note the server heard. */
  const voice = (text: string | undefined): { voiceToken?: string } => {
    const voiceToken = text ? opts.voiceTokenFor?.(text) : undefined;
    return voiceToken ? { voiceToken } : {};
  };

  return {
    notificationSettings: () => request<NotificationSettings>('GET', '/notification-settings'),
    saveNotificationSettings: (body: NotificationSettingsInput) => request<NotificationSettings>('PUT', '/notification-settings', body),
    appSettings: () => request<{ draftStyle: string; quietLine: boolean; logoUrl?: string | null; codePrefix?: string; secretDetails?: SecretDetailsScope; switches: AppSettingsSwitches | null }>('GET', '/settings'),
    saveCodePrefix: (codePrefix: string) => request<{ ok: true; codePrefix: string }>('POST', '/settings/code-prefix', { codePrefix }),
    ownerAlerts: () => request<OwnerAlerts>('GET', '/settings/owner-alerts'),
    saveOwnerAlerts: (body: { minSeverity?: OwnerAlertSeverity; categories?: Record<string, boolean> }) => request<OwnerAlerts>('PUT', '/settings/owner-alerts', body),
    /** The agency owner's own portal enquiry alerts (Bayut, Dubizzle, Nawy); managers always get them. */
    portalAlerts: () => request<{ on: boolean }>('GET', '/settings/portal-alerts'),
    savePortalAlerts: (on: boolean) => request<{ on: boolean }>('PUT', '/settings/portal-alerts', { on }),
    saveAppSettings: (body: { draftStyle?: string; quietLine?: boolean; secretDetails?: SecretDetailsScope; switches?: Partial<AppSettingsSwitches> }) => request<{ ok: true }>('POST', '/settings', body),
    trialOptions: () => request<{ enabled: boolean; waAvailable: boolean; /** Missing on an older server: Telegram works. */ tgAvailable?: boolean; tiers: Record<'solo' | 'team', { enabled: boolean; days: number; credits: number; seats: number; units: number }> }>('GET', '/auth/trial-options?waCode=1'),
    signup: (body: { name: string; phone: string; email?: string; agency?: string; tier?: 'solo' | 'team'; channel?: 'telegram' | 'whatsapp'; lang?: 'ar' | 'en'; referral?: string; source?: SignupSource }) => request<{ ok: boolean; channel: 'telegram' | 'whatsapp'; verifyUrl: string; pollToken?: string; phone: string; codeMinutes: number }>('POST', '/auth/signup', { ...body, flow: 'code' }),
    /** Progress only: it never returns a session. */
    signupStatus: (pollToken: string) => request<{ status: WaStatus }>('POST', '/auth/signup/status', { pollToken }),
    signupVerify: (pollToken: string, code: string) => request<{ status: 'verified' } & LoginResult>('POST', '/auth/signup/verify', { pollToken, code }),
    whatsappLoginStart: (phone: string) => request<{ ok: true; loginUrl: string; pollToken: string; expiresMinutes: number }>('POST', '/auth/whatsapp-login/start', { phone, flow: 'code' }),
    whatsappLoginStatus: (pollToken: string) => request<{ status: WaStatus }>('POST', '/auth/whatsapp-login/status', { pollToken }),
    whatsappLoginVerify: (pollToken: string, code: string) => request<{ status: 'verified' } & LoginResult>('POST', '/auth/whatsapp-login/verify', { pollToken, code }),
    requestCode: (phone: string) => request<{ ok: true; codeMinutes: number; requestId?: string }>('POST', '/auth/code/request', { phone }),
    /** requestId: from requestCode (a newer server), so wrong tries count against this request only. */
    verifyCode: (phone: string, code: string, requestId?: string) => request<LoginResult>('POST', '/auth/code/verify', { phone, code, ...(requestId ? { requestId } : {}) }),
    logout: () => request<{ ok: true }>('POST', '/auth/logout', {}),
    /** Ends every session of this person, this one included. An older server answers 404. */
    logoutAll: () => request<{ ok: true }>('POST', '/auth/logout-all', {}),
    /** Registers a device token for biometric re-sign-in (requires active session). */
    biometricRegister: (deviceLabel?: string) => request<{ ok: true; biometricToken: string; expiresAt: string; brokerName: string }>('POST', '/auth/biometric/register', deviceLabel ? { deviceLabel } : {}),
    /** Signs back in using a previously registered biometric token. */
    biometricLogin: (biometricToken: string) => request<{ status: 'verified' } & LoginResult>('POST', '/auth/biometric/login', { biometricToken }),
    /** Revokes a biometric token (or all of the current broker's tokens when authenticated without one). */
    biometricRevoke: (biometricToken?: string) => request<{ ok: true }>('POST', '/auth/biometric/revoke', biometricToken ? { biometricToken } : {}),
    /** What deleting means for this person, or null on an older server that cannot say. */
    deletionInfo: async (): Promise<{ scope: 'account' | 'solo' | 'agency'; codeRequired: boolean; hasActiveStoreSubscription?: boolean; storeProvider?: StoreProvider | null } | null> => {
      try {
        return await request<{ scope: 'account' | 'solo' | 'agency'; codeRequired: boolean; hasActiveStoreSubscription?: boolean; storeProvider?: StoreProvider | null }>('GET', '/me/delete');
      } catch (e) {
        if (e instanceof ApiClientError && e.status === 404) return null;
        throw e;
      }
    },
    /** The owner of an agency with a team: sends the code that confirms the deletion. */
    sendDeletionCode: () => request<{ ok: true; requestId: string; codeMinutes: number }>('POST', '/me/delete/code', {}),
    deleteAccount: (proof?: { code: string; requestId: string }) => request<{ ok: true; scope: 'account' | 'agency'; confirmed?: boolean }>('POST', '/me/delete', { confirm: 'DELETE', ...proof }),
    me: (signal?: AbortSignal) => request<{ broker: ApiBroker; workspace?: ApiWorkspace | null; inviteRoles?: string[]; onboarding?: { hasUnit: boolean; hasSharedLink: boolean; telegramConnected: boolean; hasAsked?: boolean; hasPhotos?: boolean }; checklist?: ApiChecklist; tips?: ApiTipsState; /** The sample office: `available` when it can be opened, `on` while its data is what the calls read. Missing on an older server. */ sample?: { on: boolean; available: boolean }; /** The tour of the sample office, sent only while it is on; the words are already in the person's language. */ tour?: ApiTourStep[]; agency: ApiAgency; rights: Rights; nav?: Nav; expiresAt: string; testSwitch: ApiTestSwitch | null; platformOwner?: boolean }>('GET', '/me', undefined, undefined, signal),
    /** The first steps list: hide it, bring it back on Home, or tick a step that opening its page completes. */
    checklist: (action: 'close' | 'open' | 'seen', step?: string) => request<{ ok: true }>('POST', '/me/checklist', { action, step }),
    /** Daily unused-feature tips: got_it | try | dismiss | reopen. */
    tips: (action: 'got_it' | 'try' | 'dismiss' | 'reopen', tip?: string) => request<{ ok: true; paused: boolean; skips: number }>('POST', '/me/tips', { action, tip }),
    /** Ask manager / owner / team lead for help on a lead. */
    leadHelpRequests: (ref: string) => request<{ items: ApiLeadHelpRequest[] }>('GET', `/leads/${encodeURIComponent(ref)}/requests`),
    leadAskHelp: (ref: string, version: number, to: 'team_lead' | 'manager' | 'owner', text: string) =>
      request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/request`, { version, to, text }),
    leadHandleHelp: (ref: string, version: number, reply?: string) =>
      request<{ lead: ApiLead; closed: number }>('POST', `/leads/${encodeURIComponent(ref)}/request/handle`, { version, reply }),
    openLeadHelpRequests: () => request<{ items: ApiOpenLeadRequest[] }>('GET', '/requests'),
    testRole: (role: string) => request<{ ok: true; role: string }>('POST', '/test-role', { role }),
    testAct: (user: string) => request<{ ok: true }>('POST', '/test-act', { user }),
    testRefresh: (signal?: AbortSignal) => request<{ ok: true; refreshedAt: string | null }>('POST', '/test-refresh', undefined, undefined, signal),
    testView: (view: 'home' | 'other') => request<{ ok: true; viewing: boolean }>('POST', '/test-view', { view }),
    units: (q: UnitsQuery = {}) => request<UnitsPage>('GET', '/units', undefined, { ...q }),
    map: (f: MapFilters = {}) => request<MapData>('GET', '/map', undefined, { ...f }),
    mapUnits: (placeId: string, f: MapFilters = {}) => request<MapUnits>('GET', `/map/places/${encodeURIComponent(placeId)}/units`, undefined, { ...f }),
    search: (q: string, o: { ai?: boolean; drop?: boolean; status?: UnitStatus; offset?: number; f?: string; market?: 'resale' | 'primary'; sort?: string } = {}) => request<SearchResult>('GET', '/search', undefined, { q, ai: o.ai, drop: o.drop, status: o.status, offset: o.offset, f: o.f, market: o.market, sort: o.sort, ...voice(q) }),
    leadCounts: (q?: string, broker?: string, assigned?: 'last', queue?: LeadQueue, source?: string, createdBy?: string, more: { team?: string; days?: string; from?: string; to?: string; window?: HomeWindow } = {}) => request<{ counts: Record<string, number> }>('GET', '/leads/counts', undefined, { q, broker, assigned, queue, source, createdBy, ...more }),
    leadFilters: () => request<LeadFiltersOptions>('GET', '/leads/filters'),
    /** Sends a recorded note; the server writes it down and answers the text to search. */
    voiceToText: (file: VoiceFile, actionId?: string) => {
      const form = new FormData();
      form.append('voice', file as unknown as Blob);
      if (actionId) form.append('actionId', actionId);
      return request<{ q: string; voiceToken?: string }>('POST', '/search/voice', form);
    },
    /** Whether this phone may look for a quick fix (a switch the platform owner holds, off at first). An older server answers 404. */
    appFixes: () => request<{ open: boolean }>('GET', '/app-fixes'),
    config: (signal?: AbortSignal) => request<AppConfig>('GET', '/config', undefined, undefined, signal),
    registerDevice: (token: string, platform: 'android' | 'ios') => request<{ ok: true }>('POST', '/devices', { token, platform }),
    removeDevice: (token: string) => request<{ ok: true }>('POST', '/devices/remove', { token }),
    /** days or from/to (YYYY-MM-DD): only leads created in that period, the dashboard's own window. */
    leads: (o: { tab?: LeadTab; q?: string; offset?: number; broker?: string; team?: string; assigned?: 'last'; queue?: LeadQueue; source?: string; createdBy?: string; days?: string; from?: string; to?: string; window?: HomeWindow; performer?: string } = {}) => request<LeadsPage>('GET', '/leads', undefined, { tab: o.tab && o.tab !== 'all' ? o.tab : undefined, q: o.q, offset: o.offset || undefined, broker: o.broker, team: o.team, assigned: o.assigned, queue: o.queue, source: o.source, createdBy: o.createdBy, days: o.days, from: o.from, to: o.to, window: o.window, performer: o.performer }),
    coldCallSheets: (status: 'active' | 'archived' | 'all' = 'active', offset = 0) => request<{ sheets: ColdCallSheet[]; manageEnabled: boolean; canUpload?: boolean }>('GET', '/cold-calls/sheets', undefined, { status, offset: offset || undefined }),
    previewColdCallImport: (file: UploadFile, title: string, sourceLabel: string) => {
      const form = new FormData();
      form.append('file', file as unknown as Blob);
      form.append('title', title);
      form.append('sourceLabel', sourceLabel);
      return request<{ id: string; counts: Record<string, number> & { repeated?: number }; assigned: number }>('POST', '/cold-calls/import', form);
    },
    applyColdCallImport: (id: string, unassigned: boolean, acceptChanges = false) => request<{ sheet: ColdCallSheet }>('POST', `/cold-calls/import/${encodeURIComponent(id)}/apply`, { unassigned, ...(acceptChanges ? { acceptChanges } : {}) }),
    coldCallRuns: (sheetId: string) => request<{ runs: ColdCallRun[] }>('GET', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/runs`),
    startColdCallRun: (sheetId: string, campaignName: string) => request<{ run: ColdCallRun }>('POST', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/runs`, { campaignName }),
    closeColdCallRun: (sheetId: string, runId: string) => request<{ run: Omit<ColdCallRun, 'campaign_name'> }>('POST', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/runs/${encodeURIComponent(runId)}/close`),
    coldCallOutputs: (filter: HomeColdOutputFilter, offset = 0) =>
      request<{ items: { id: string; occurred_at: string; sheet: string; broker: string | null }[]; more: boolean }>('GET', '/cold-calls/outputs', undefined, { ...filter, offset }),
    nextColdCallRow: (sheetId: string | null) => request<{ row: ColdCallRow | null; assigned: number; worked: number; due: number; scheduled?: number; retryTomorrow?: number; dropped?: number }>('GET', sheetId === null ? "/cold-calls/next" : `/cold-calls/sheets/${encodeURIComponent(sheetId)}/next`),
    coldCallRows: (sheetId: string, o: { status?: ColdCallStatus; offset?: number } = {}) => request<ColdCallSheetPage>('GET', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/rows`, undefined, { status: o.status, offset: o.offset || undefined }),
    archiveColdCallSheet: (sheetId: string, archived: boolean, version?: number) => request<{ ok: true; sheet: ColdCallSheet }>('POST', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/archive`, { archived, ...(version !== undefined ? { version } : {}) }),
    assignColdCallSheet: (sheetId: string, assigneeId: string | null, version?: number) => request<{ ok: true; sheet: ColdCallSheet; count: number }>('POST', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/assign`, { assigneeId, ...(version !== undefined ? { version } : {}) }),
    assignColdCallRow: (rowId: string, assigneeId: string | null, version: number) => request<{ ok: true; row: ColdCallRow }>('POST', `/cold-calls/rows/${encodeURIComponent(rowId)}/assign`, { assigneeId, version }),
    updateColdCallStatus: (rowId: string, body: { status: ColdCallStatus; notes?: string; callbackAt?: string; phoneSlot?: 1 | 2; version: number }) => request<{ ok: true; row: ColdCallRow; undoable?: boolean; undoKind?: 'dnc' | 'no_answer'; callbackCancelled?: boolean; otherSheets?: number }>('POST', `/cold-calls/rows/${encodeURIComponent(rowId)}/status`, body),
    /** Undoes the last wrong-number, do-not-contact, or no-answer mark on a row. */
    undoColdCallMark: (rowId: string, version: number) => request<{ ok: true; row: ColdCallRow }>('POST', `/cold-calls/rows/${encodeURIComponent(rowId)}/undo`, { version }),
    /** Manager only: lifts do-not-contact from the row's numbers. */
    unblockColdCallRow: (rowId: string) => request<{ ok: true; row: ColdCallRow }>('POST', `/cold-calls/rows/${encodeURIComponent(rowId)}/unblock`, {}),
    /** A caller flags one number of a row for owner/manager review; it pauses in the queue meanwhile. */
    requestColdCallRemoval: (rowId: string, body: { phoneSlot: 1 | 2; reason?: string; version?: number }) => request<{ ok: true; duplicate: boolean; row: ColdCallRow }>('POST', `/cold-calls/rows/${encodeURIComponent(rowId)}/removal`, body),
    /** Owner/manager Review: pending first, then history; optionally one campaign run. */
    /** Owner/manager Results for a sheet, or one run with runId; from/to are YYYY-MM-DD (Cairo days, inclusive). */
    coldCallResults: (sheetId: string, q: { runId?: string; from?: string; to?: string } = {}) => request<ColdCallResults>('GET', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/results`, undefined, { runId: q.runId, from: q.from, to: q.to }),
    coldCallCompareRuns: (sheetId: string) => request<ColdCallRunCompare>('GET', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/results/compare`),
    coldCallOutcomeRows: (sheetId: string, kind: ColdCallOutcomeKind, q: { runId?: string; from?: string; to?: string } = {}) => request<ColdCallOutcomeRows>('GET', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/results/rows`, undefined, { kind, runId: q.runId, from: q.from, to: q.to }),
    coldCallRemovals: (sheetId: string, runId?: string) => request<{ requests: ColdCallRemovalRequest[] }>('GET', `/cold-calls/sheets/${encodeURIComponent(sheetId)}/removals`, undefined, { runId }),
    decideColdCallRemoval: (requestId: string, decision: 'approve' | 'reject') => request<{ ok: true; row: ColdCallRow }>('POST', `/cold-calls/removals/${encodeURIComponent(requestId)}/${decision}`, {}),
    /** Owner/manager do-not-contact list. */
    coldCallDoNotContact: (q: { q?: string; offset?: number } = {}) => request<{ numbers: ColdCallBlockedNumber[]; more: boolean }>('GET', '/cold-calls/do-not-contact', undefined, { q: q.q, offset: q.offset }),
    liftColdCallBlock: (phone: string) => request<{ ok: true }>('POST', '/cold-calls/do-not-contact/remove', { phone }),
    updateColdCallNotes: (rowId: string, body: { notes: string | null; version: number }) => request<{ ok: true; row: ColdCallRow }>('POST', `/cold-calls/rows/${encodeURIComponent(rowId)}/notes`, body),
    convertColdCallRow: (rowId: string, body: { name?: string; notes?: string; kind?: "buyer" | "tenant"; requestCriteria?: LeadRequestCriteria; route?: 'self' | 'round_robin'; version: number }) => request<{ outcome: 'converted' | 'existing_lead'; row: ColdCallRow; requestError?: string; lead?: { id: string; ref: string } }>('POST', `/cold-calls/rows/${encodeURIComponent(rowId)}/convert`, body),
    convertColdCallRowToOwner: (rowId: string, body: { name?: string; notes?: string; version: number }) => request<{ outcome: 'created' | 'existing_owner' | 'vip_protected'; row: ColdCallRow; owner?: { id: string; code: string; name: string | null } }>('POST', `/cold-calls/rows/${encodeURIComponent(rowId)}/convert-owner`, body),
    coldCallUnitPrefill: (rowId: string, includeNotes = true) => request<ColdCallUnitPrefill>('GET', `/cold-calls/rows/${encodeURIComponent(rowId)}/unit-prefill`, undefined, { includeNotes: includeNotes ? '1' : '0' }),
    lead: (ref: string) => request<LeadDetail>('GET', `/leads/${encodeURIComponent(ref)}`),
    /** Sets a viewing. Nothing is sent: the answer carries the client's message and link for the broker to send or not. */
    setViewing: (ref: string, o: { version: number; at: string; unitCode?: string; place?: string; lang: Lang; requestId?: string }) => request<ViewingSet>('POST', `/leads/${encodeURIComponent(ref)}/viewing`, o),
    viewings: (o: { from?: string; to?: string; tomorrow?: boolean; all?: boolean; broker?: string; homeQueue?: 'today' | 'overdue'; scope?: HomeScope; limit?: number; offset?: number; calls?: boolean } = {}) => request<{ items: ApiViewing[]; offset?: number; hasMore?: boolean }>('GET', '/viewings', undefined, { from: o.from, to: o.to, tomorrow: o.tomorrow ? '1' : undefined, all: o.all ? '1' : undefined, broker: o.broker, homeQueue: o.homeQueue, scope: o.scope, limit: o.limit, offset: o.offset, calls: o.calls ? '1' : undefined }),
    recordViewingOutcome: (id: string, outcome: 'attended' | 'no_show', note?: string, version?: number, requestId?: string) => request<{ ok: true; replay?: boolean; viewing: ApiViewing | null; lead: ApiLead }>('POST', `/viewings/${encodeURIComponent(id)}/outcome`, { outcome, ...(note ? { note } : {}), ...(version === undefined ? {} : { version }), ...(requestId ? { requestId } : {}) }),
    slots: (from: string, to: string) => request<{ items: ApiSlot[] }>('GET', '/slots', undefined, { from, to }),
    sentLinks: (offset = 0) => request<{ offset: number; hasMore: boolean; items: SentLink[] }>('GET', '/links', undefined, { offset: offset || undefined }),
    extractLead: (message: string) => request<{ aiFailed?: boolean; name: string; phones: string[]; kind: ApiLead['kind'] | null; source: string; note: string; requestCriteria?: LeadRequestCriteria; portal?: undefined } | { portal: true; enquiry: PortalEnquiryRead }>('POST', '/leads/extract', { message }),
    createLead: (l: NewLead) => request<{ outcome: 'created' | 'merged'; lead: ApiLead; wasClosed?: boolean; previousStage?: LeadStage; requestError?: string }>('POST', '/leads', { lawfulBasis: 'client_request', ...l }),
    askResults: (a: AskQuery) => request<AskResults>('GET', '/ask/results', undefined, { q: a.q, page: a.page ?? 1, per: a.per, sort: a.sort ?? 'best', drop: a.drop?.length ? a.drop.join(',') : undefined, pmin: a.pmin, pmax: a.pmax, amin: a.amin, amax: a.amax, dmax: a.dmax, imax: a.imax, bed: a.bed, units: a.units, f: a.token, sl: a.token ? a.logId : undefined, ...voice(a.q) }),
    /** What the broker did next, for the search log. Never blocks the screen. */
    askAction: (logId: string, action: AskAction, detail?: string) => request<void>('POST', '/ask/action', { log_id: logId, action, detail }),
    askReport: (logId: string, note: string) => request<{ ok: true }>('POST', '/ask/report', { log_id: logId, note }),
    /** forwardTo: the WhatsApp number to forward to, only while it is open for this broker. */
    reviewList: (signal?: AbortSignal) => request<{ items: ReviewListItem[]; forwardTo?: string | null; forwardMax?: number }>('GET', '/review-list', undefined, undefined, signal),
    /** Keeps one share. The same shareKey twice is kept once; photos must already be in storage (photoUploadLinks). */
    reviewAdd: (b: { text?: string; photoKeys?: string[]; shareKey: string }) => request<{ id: string; joined?: boolean; repeat?: boolean }>('POST', '/review-list', { text: b.text, photo_keys: b.photoKeys ?? [], share_key: b.shareKey }),
    /** Moves photos and/or the message (or everything) to another item; no `to` makes a new one. */
    reviewMove: (id: string, b: { photoKeys?: string[]; text?: boolean; all?: boolean; to?: string }) => request<{ id: string }>('POST', `/review-list/${encodeURIComponent(id)}/move`, { photo_keys: b.photoKeys ?? [], text: Boolean(b.text), all: Boolean(b.all), to: b.to ?? null }),
    reviewRemove: (id: string) => request<{ id: string }>('POST', `/review-list/${encodeURIComponent(id)}/remove`, {}),
    reviewRestore: (id: string) => request<{ id: string }>('POST', `/review-list/${encodeURIComponent(id)}/restore`, {}),
    /** The item was saved on another screen (a portal enquiry): it leaves the list. */
    reviewDone: (id: string) => request<{ ok: boolean }>('POST', `/review-list/${encodeURIComponent(id)}/done`, {}),
    clientRequests: (tab: 'pending' | 'fulfilled', page = 1) => request<ClientRequestsPage>('GET', '/client-requests', undefined, { tab, page }),
    addClientRequest: (q: string, lead: string | undefined, alerts: boolean) => request<ClientRequest & { alertsBlocked?: string[] }>('POST', '/client-requests', { q, ...(lead ? { lead } : {}), alerts }),
    clientRequestDelete: (id: string) => request<{ ok: boolean }>('POST', `/client-requests/${encodeURIComponent(id)}/delete`, {}),
    clientRequestFulfil: (id: string) => request<{ ok: boolean }>('POST', `/client-requests/${encodeURIComponent(id)}/fulfil`, {}),
    notificationsInbox: (page = 1, unread = false) => request<InboxPage>('GET', '/notifications', undefined, unread ? { page, unread: 1 } : { page }),
    notificationTest: () => request<{ ok: boolean; reason?: 'no_device' | 'not_configured' | 'failed' }>('POST', '/notifications/test', {}),
    notificationsUnread: () => request<{ unread: number }>('GET', '/notifications/unread-count'),
    notificationRead: (id: string) => request<{ ok: boolean; unread: number }>('POST', `/notifications/${encodeURIComponent(id)}/read`, {}),
    notificationDelete: (id: string) => request<{ ok: boolean; unread: number }>('POST', `/notifications/${encodeURIComponent(id)}/delete`, {}),
    notificationsReadAll: () => request<{ ok: boolean; unread: number }>('POST', '/notifications/read-all', {}),
    notificationsDeleteAll: () => request<{ ok: boolean; unread: number }>('POST', '/notifications/delete-all', {}),
    leadLang: (ref: string, version: number, lang: 'ar' | 'en' | null) => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/lang`, { lang, version }),
    leadCalled: (ref: string, version: number, outcome?: CallOutcome) => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/contacted`, { version, ...(outcome ? { outcome } : {}) }),
    nudgeBroker: (id: string) => request<void>('POST', `/brokers/${encodeURIComponent(id)}/nudge`, {}),
    nudgeLead: (ref: string) => request<{ ok: true }>('POST', `/leads/${encodeURIComponent(ref)}/nudge`, {}),
    previewDistribution: () => request<{ total: number; recipients: { id: string; name: string; count: number }[] }>('GET', '/leads/distribute-unassigned'),
    distributeUnassigned: () => request<{ assigned: number; refused?: number }>('POST', '/leads/distribute-unassigned', {}),
    nudgeOverdueBrokers: () => request<{ nudged: number; skipped: number; totalBrokers: number; capped: boolean }>('POST', '/leads/nudge-overdue', {}),
    assistantQuery: (body: { q: string; mode?: AssistantMode; lang?: Lang; previousContext?: AssistantContext | null; homeContext?: HomeAssistantContext; actionId?: string; selection?: string; channel?: 'text' | 'voice' }) => request<AssistantQueryResponse>('POST', '/assistant/query', { ...body, ...voice(body.q) }),
    searchShortcuts: (lang: Lang, scope?: HomeScope) => request<SearchShortcutsResponse>('GET', '/assistant/shortcuts', undefined, { lang, ...(scope ? { scope } : {}) }),
    assistantConfirm: (actionId: string) => request<{ ok: boolean; status?: string }>('POST', '/assistant/confirm', { actionId }),
    assistantCancel: (actionId: string) => request<{ ok: boolean; confirmStatus?: string }>('POST', '/assistant/cancel', { actionId }),
    assistantEvidence: (filter: AssistantEvidenceFilter, offset: number) =>
      request<AssistantEvidencePage>('POST', '/assistant/evidence', { filter, offset }),
    assistantFeedback: (body: AssistantFeedback) => request<void>('POST', '/assistant/feedback', body),
    unitMatchingLeads: (code: string) => request<{ partial: boolean; items: { ref: string; name: string | null; reason?: string }[] }>('GET', `/units/${encodeURIComponent(code)}/matching-leads`),
    addLeadRequest: (ref: string, requestCriteria: LeadRequestCriteria, token?: string) => request<{ id: string; alertsEnabled?: boolean; alertsBlocked?: string[] }>('POST', `/leads/${encodeURIComponent(ref)}/client-requests`, { requestCriteria, ...(token ? { token } : {}) }),
    previewLeadRequest: (body: { kind: ApiLead['kind']; requestCriteria: LeadRequestCriteria; token?: string }) =>
      request<{ ok: boolean; empty: boolean; total: number; summary: string; alertsEligible: boolean; alertsBlocked: string[]; usingDefaultFx: string[] }>('POST', '/leads/request-preview', body),
    updateLeadRequest: (ref: string, requestId: string, requestCriteria: LeadRequestCriteria) => request<{ id: string; alertsEnabled?: boolean }>('POST', `/leads/${encodeURIComponent(ref)}/client-requests/${encodeURIComponent(requestId)}`, { requestCriteria }),
    leadMatches: (ref: string, adjustments?: LeadMatchAdjustments) => request<{ requests: { id: string; summary: string; criteria: Record<LeadMatchField, number | null>; edit?: LeadRequestCriteria; total: number; alertsEnabled?: boolean; alertsBlocked?: string[]; items: { code: string; title: string | null; priceDisplay?: string | null; compound?: string | null; area?: string | null; updatedAt?: string | null; updatedDaysAgo?: number | null; isPrimary?: boolean; pendingReports?: number; matchStatus?: 'new' | 'alerted' | 'shortlisted' | 'sent_to_client' | 'dismissed' | null; reasons?: MatchReason[] }[] }[] }>('GET', `/leads/${encodeURIComponent(ref)}/matches`, undefined, adjustments),
    confirmUnitShare: (ref: string, code: string) => request<{ ok: boolean; refreshedAvailability: boolean }>('POST', `/leads/${encodeURIComponent(ref)}/send/confirm`, { code }),
    setLeadMatchStatus: (ref: string, body: { code: string; status: 'new' | 'shortlisted' | 'dismissed'; dismissReason?: string; searchId?: string }) =>
      request<{ ok: boolean; status: string; dismissReason?: string | null }>('POST', `/leads/${encodeURIComponent(ref)}/matches/status`, body),
    setLeadRequestAlerts: (ref: string, requestId: string, enabled: boolean) =>
      request<{ ok: boolean; alertsEnabled: boolean }>('POST', `/leads/${encodeURIComponent(ref)}/client-requests/${encodeURIComponent(requestId)}/alerts`, { enabled }),
    fulfilLeadRequest: (ref: string, requestId: string) =>
      request<{ ok: boolean }>('POST', `/leads/${encodeURIComponent(ref)}/client-requests/${encodeURIComponent(requestId)}/fulfil`, {}),
    reportUnit: (code: string, body: { kind: 'price_change' | 'sold' | 'unavailable'; suggestedPrice?: number; suggestedCurrency?: string; note?: string }) =>
      request<{ ok: boolean; grouped: boolean; report: { id: string; kind: string; report_count: number; status: string } }>('POST', `/units/${encodeURIComponent(code)}/report`, body),
    /** Open reports on resale and rental units, 100 a page (managers and data entry). */
    unitReports: (offset?: number) => request<{ total: number; items: UnitReport[] }>('GET', '/unit-reports', undefined, { offset }),
    resolveUnitReport: (id: string, status: 'resolved' | 'dismissed') => request<{ ok: boolean }>('POST', `/unit-reports/${encodeURIComponent(id)}/resolve`, { status }),
    leadCommand: (body: { text: string }) => request<LeadCommandResponse>('POST', '/leads/command', { ...body, ...voice(body.text) }),
    leadUpdate: (ref: string, change: LeadUpdateInput) =>
      request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/update`, { ...change, ...voice(change.text) }),
    leadStage: (ref: string, version: number, stage: LeadStage, lostReason?: string, yes?: Record<string, string>) => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/stage`, { version, stage, lostReason, ...yes }),
    completeLeadFollowUp: (ref: string, version: number, note?: string, showing?: boolean, came?: boolean, expected?: { at?: string | null; kind?: string | null; eventId?: string | null }) => request<{ lead: ApiLead; undoEventId?: string | null }>('POST', `/leads/${encodeURIComponent(ref)}/follow-up/complete`, { version, ...(note ? { note } : {}), ...(showing ? { showing } : {}), ...(came === false ? { came } : {}), ...(expected?.at ? { expectedAt: expected.at } : {}), ...(expected?.kind ? { expectedKind: expected.kind } : {}), ...(expected?.eventId ? { expectedEventId: expected.eventId } : {}) }),
    /** Moves the open follow-up one Cairo day on (the website's Postpone a day). */
    postponeLeadFollowUp: (ref: string, version?: number, expected?: { at?: string | null; kind?: string | null; eventId?: string | null }) => request<{ lead: ApiLead; moved?: { text: string; wa: string | null } }>('POST', `/leads/${encodeURIComponent(ref)}/follow-up/postpone`, { ...(version === undefined ? {} : { version }), ...(expected?.at ? { expectedAt: expected.at } : {}), ...(expected?.kind ? { expectedKind: expected.kind } : {}), ...(expected?.eventId ? { expectedEventId: expected.eventId } : {}) }),
    cancelFollowUpCall: (ref: string, version: number) => request<{ lead: ApiLead; undoEventId?: string | null }>('POST', `/leads/${encodeURIComponent(ref)}/follow-up/cancel`, { version }),
    cancelShowing: (ref: string, version: number, requestId?: string) => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/viewing/cancel`, { version, ...(requestId ? { requestId } : {}) }),
    leadFollowUp: (ref: string, version: number, at: string, kind: 'call' | 'viewing', note?: string) => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/follow-up`, { version, at, kind, note }),
    leadDraft: (ref: string, lang: 'ar' | 'en') => request<{ text: string; wa: string | null }>('POST', `/leads/${encodeURIComponent(ref)}/draft`, { lang }),
    leadSend: (ref: string, code: string, lang: 'ar' | 'en') => request<{ url: string }>('POST', `/leads/${encodeURIComponent(ref)}/send`, { code, lang, confirm: true }),
    /** What a merge would keep and where the two records disagree; nothing changes. */
    leadMergePreview: (ref: string, other: string) => request<LeadMergePreview>('GET', `/leads/${encodeURIComponent(ref)}/merge/preview`, undefined, { other }),
    /** With the previewed versions; where both have a broker or an open follow-up, the manager's choice of which stays. */
    leadMerge: (ref: string, other: string, confirm: string, choices: { keepVersion?: number; dropVersion?: number; assigneeChoice?: 'keep' | 'drop'; followUpChoice?: 'keep' | 'drop' } = {}) =>
      request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/merge`, { other, confirm, ...choices }),
    leadErase: (ref: string, confirm: string) => request<{ ok: true }>('POST', `/leads/${encodeURIComponent(ref)}/erase`, { confirm }),
    leadNote: (ref: string, version: number, text: string) => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/note`, { version, text }),
    /** Reads a pasted/shared message and/or up to 2 voice notes into the add-unit fields. Nothing is saved. */
    extractUnit: (o: { describe?: string; voice?: UploadFile; voices?: UploadFile[]; fields?: UnitFields }) => {
      const form = new FormData();
      if (o.describe) form.append('describe', o.describe);
      const voices = o.voices?.length ? o.voices : o.voice ? [o.voice] : [];
      for (const v of voices) form.append('voice', v as unknown as Blob);
      if (o.fields) form.append('fields', JSON.stringify(o.fields));
      return request<{ fields: UnitFields }>('POST', '/units/extract', form);
    },
    /** The owner's phone is already one of the broker's clients: the owner's name and the lead code to fill in (nothing is saved). */
    ownerLookup: (phone: string) => request<{ found: boolean; ref?: string; name?: string }>('GET', `/units/owner-lookup?phone=${encodeURIComponent(phone)}`),
    /** `code` set (edit): the review also lists what would change. */
    reviewUnit: (fields: UnitFields, photoCount: number, code?: string) => request<ReviewResult>('POST', '/units/review', { fields, photoCount, ...(code ? { code } : { new_unit: true }) }),
    /** An error caught inside the app (a screen crash); the server keeps it with the failures and alerts the owner. */
    reportClientError: (body: { message: string; screen?: string; stack?: string; platform: string; appVersion: string }) => request<unknown>('POST', '/client-error', body),
    /** Saves the unit; photos are sent in the broker's order. */
    createUnit: (fields: UnitFields, photos: UploadFile[], saveKey?: string, photoKeys?: string[], coldCallRowId?: string, chatPost?: { chatFp: string; postFp: string }, reviewItem?: string) => {
      const form = new FormData();
      if (reviewItem) form.append('review_item', reviewItem);
      if (coldCallRowId) form.append('cc_row', coldCallRowId);
      if (chatPost) {
        form.append('chat_fp', chatPost.chatFp);
        form.append('post_fp', chatPost.postFp);
      }
      form.append('fields', JSON.stringify(fields));
      if (saveKey) form.append('save_key', saveKey);
      if (photoKeys?.length) form.append('photo_keys', JSON.stringify(photoKeys));
      for (const p of photos) form.append('photos', p as unknown as Blob);
      return request<{ code: string; photos: number; photosFailed: number }>('POST', '/units', form);
    },
    searchHome: (window: HomeWindow = 'week', scope: HomeScope = 'me') => request<SearchHomeData>('GET', '/today/home', undefined, { window, scope }),
    overdueUnits: (offset: number) => request<{ total: number; items: TodayOldUnit[] }>('GET', '/today/overdue-units', undefined, { offset }),
    today: (opts?: { agenda?: TodayAgendaFilter; scope?: HomeScope; offset?: number; limit?: number }) => request<TodayData>('GET', '/today', undefined, opts),
    unit: (code: string) => request<ApiUnitDetail>('GET', `/units/${encodeURIComponent(code)}`),
    ownerConfirm: (code: string) => request<{ can: boolean; pending: { id: number; answer: OwnerAnswer; newPrice: number | null } | null }>('GET', `/units/${encodeURIComponent(code)}/owner-confirm`),
    ownerLink: (code: string, showPrice: boolean) => request<{ url: string; whatsapp: string }>('POST', `/units/${encodeURIComponent(code)}/owner-link`, { showPrice }),
    decideOwnerAnswer: (code: string, id: number, approve: boolean) => request<{ ok: true }>('POST', `/units/${encodeURIComponent(code)}/owner-answer/${id}`, { approve }),
    confirmOwnerByPhone: (code: string) => request<{ ok: true }>('POST', `/units/${encodeURIComponent(code)}/owner-phone-confirm`),
    recordShortlistAnswer: (id: string, code: string, answer: ShortlistAnswer['answer'], reason?: ShortlistAnswer['reason']) => request<{ ok: true }>('POST', `/compare/${id}/answer`, { code, answer, ...(reason ? { reason } : {}) }),
    /** fixes is missing on an older server. broker: one broker's units (managers). */
    unitsToConfirm: (broker?: string) => request<{ answered: UnitToConfirm[]; waiting: UnitToConfirm[]; due: UnitToConfirm[]; fixes?: UnitFixes }>('GET', `/units/confirm${broker ? `?broker=${encodeURIComponent(broker)}` : ''}`),
    showingReason: (ref: string) => request<{ ask: { eventId: number } | null }>('GET', `/leads/${encodeURIComponent(ref)}/showing-reason`),
    saveShowingReason: (ref: string, eventId: number, reaction: ShowingReaction) => request<{ ok: true; suggestStage: 'negotiation' | null }>('POST', `/leads/${encodeURIComponent(ref)}/showing-reason`, { eventId, reaction }),
    unitContact: (code: string) => request<{ name: string | null; phone: string | null }>('GET', `/units/${encodeURIComponent(code)}/contact`),
    /** `to` is a lead ref (L-0042) or a mobile number; leave it out to share without a client. */
    unitMessage: (code: string, lang: Lang) => request<{ message: string }>('GET', `/units/${encodeURIComponent(code)}/message`, undefined, { lang }),
    unitShareLink: (code: string, lang: Lang, to?: string) => request<{ url: string; recipientPhone: string | null; leadLinked: boolean }>('POST', `/units/${encodeURIComponent(code)}/share-link`, { lang, ...(to ? { to } : {}) }),
    /** Omitted choices fall back to the platform's defaults on the server. */
    unitAd: (code: string, o: Partial<AdOptions> = {}) => request<UnitAd>('GET', `/units/${encodeURIComponent(code)}/ad`, undefined, { platform: o.platform, lang: o.lang, price: o.price, contact: o.contact, logo: o.logo === undefined ? undefined : o.logo ? '1' : '0', hooks: o.hooks === undefined ? undefined : o.hooks.join(',') }),
    unitAdCheck: (code: string, text: string) => request<{ warnings: AdWarning[] }>('POST', `/units/${encodeURIComponent(code)}/ad/check`, { text }),
    /** Managers only (others get 404). 30 per page. */
    adCompounds: (q: { q?: string; filter?: AdCompoundFilter; page?: number } = {}) => request<AdCompoundsPage>('GET', '/ads/compounds', undefined, { ...q }),
    adCompound: (placeId: string) => request<AdCompoundDetail>('GET', `/ads/compounds/${encodeURIComponent(placeId)}`),
    saveAdCompound: (placeId: string, body: Partial<Record<keyof AdCompoundTexts, string>> & { hashtags?: string | string[] }) => request<{ warnings: AdFieldWarnings }>('PUT', `/ads/compounds/${encodeURIComponent(placeId)}`, body),
    resetAdCompound: (placeId: string) => request<{ ok: boolean; removed: boolean }>('DELETE', `/ads/compounds/${encodeURIComponent(placeId)}`),
    adSettings: () => request<AdSettings>('GET', '/ads/settings'),
    saveAdStyle: (body: { blocks: AdSettings['blocks']; hashtags: string | string[] } & Partial<Record<AdTextKey, string>>) => request<{ ok: boolean; warnings: AdFieldWarnings }>('PUT', '/ads/settings/style', body),
    /** `opacity` in percent (30–100). */
    saveAdLogo: (body: { position: AdLogoPosition; size: AdLogoSize; opacity: number }) => request<{ ok: boolean; logo: AdSettings['logo'] }>('PUT', '/ads/settings/logo', body),
    team: (signal?: AbortSignal) => request<{ items: TeamMember[] }>('GET', '/team', undefined, undefined, signal),
    brokerFinanceSettings: (id: string) => request<{ rate: string | null; deals: number | null; commission: string | null; canRecordMoney?: boolean; canDelegate?: boolean }>('GET', `/team/${encodeURIComponent(id)}/commission-rate`),
    setBrokerMoneyPermission: (id: string, enabled: boolean) => request<{ ok: true }>('POST', `/team/${encodeURIComponent(id)}/money-permission`, { enabled }),
    setBrokerCommissionRate: (id: string, rate: string) => request<{ ok: true }>('POST', `/team/${encodeURIComponent(id)}/commission-rate`, { rate }),
    setBrokerTarget: (id: string, details: { deals: string; commission: string }) => request<{ ok: true }>('POST', `/team/${encodeURIComponent(id)}/target`, details),
    teamRules: () => request<TeamRules>('GET', '/team/rules'),
    saveTeamRules: (b: { enabled: boolean; wait_minutes: string; start: string; end: string; days: number[]; max_jumps: number }) => request<{ rules: TeamRules['rules'] }>('POST', '/team/rules', b),
    saveTeamRouting: (b: { roundRobin: boolean; order: string[] }) => request<{ roundRobin: boolean; order: string[] }>('POST', '/team/routing', b),
    setTeamAway: (id: string, until: string | null) => request<{ id: string; awayUntil: string | null }>('POST', `/team/${encodeURIComponent(id)}/away`, { until }),
    /** samePerson: the answer to a 409 former_member (the number belonged to a suspended member, named in the error). */
    invite: (b: { name: string; phone: string; role: string; lang?: 'ar' | 'en'; samePerson?: boolean }) => request<{ ok: true; created: boolean; url: string | null; /** The number has its own account: they must accept. */ pending?: boolean; shareText?: string | null }>('POST', '/team/invite', b),
    /** Leave the team (never the agency owner): access ends and open leads go to the managers. */
    leaveTeam: () => request<{ ok: true; restored: boolean }>('POST', '/me/leave-team', { confirm: true }),
    changeRole: (id: string, role: string) => request<{ ok: true }>('POST', `/team/${id}/role`, { role }),
    /** A manager makes a broker a team lead (on) or takes it back (off: their team is cleared). */
    teamRole: (id: string, on: boolean) => request<{ ok: true; from: string; to: string }>('POST', `/team/${id}/team-role`, { on }),
    /** A manager puts a broker under a team lead, or out of any team (null). */
    setTeam: (id: string, teamLeadId: string | null) => request<{ ok: true }>('POST', `/team/${id}/team`, { teamLeadId }),
    /** released: the open leads that now wait for someone to take them. */
    deactivate: (id: string) => request<{ ok: true; released?: number }>('POST', `/team/${id}/deactivate`, {}),
    formerTeam: () => request<{ items: FormerMember[] }>('GET', '/team/former'),
    /** A new one-time Telegram start link for a member who has not linked yet. */
    teamLink: (id: string) => request<{ ok: true; url: string }>('POST', `/team/${id}/link`, {}),
    /** Undo of a deactivation: back with the leads it released. */
    undoDeactivate: (id: string) => request<{ ok: true; restored: number }>('POST', `/team/${id}/undo-deactivate`, {}),
    reactivate: (id: string) => request<{ ok: true }>('POST', `/team/${id}/reactivate`, {}),
    /** Permanent delete of a deactivated member (refused with code has_records when they own deals or listings). */
    deleteMember: (id: string) => request<{ ok: true }>('POST', `/team/${id}/delete`, {}),
    owners: (q: { q?: string; page?: number; private?: boolean; coldCallUnitless?: boolean } = {}) => request<{ items: OwnerRow[]; more: boolean }>('GET', '/owners', undefined, { q: q.q, page: q.page, private: q.private ? '1' : undefined, coldCallUnitless: q.coldCallUnitless ? '1' : undefined }),
    owner: (id: string) => request<{ owner: OwnerProfile; events: OwnerEvent[]; lead: { ref: number } | null }>('GET', `/owners/${id}`),
    editOwner: (id: string, b: { name?: string; phone?: string; notes?: string; flag?: string }) => request<{ ok: true; nameRequested: boolean }>('POST', `/owners/${id}`, b),
    deleteOwner: (id: string) => request<{ ok: true }>('POST', `/owners/${id}/delete`, {}),
    logOwnerContact: (id: string, b: { type: string; note?: string }) => request<{ ok: true }>('POST', `/owners/${id}/contact`, b),
    ownerPrivate: (id: string, value: boolean, units: string[] = []) => request<{ ok: true }>('POST', `/owners/${id}/portfolio`, { value, units }),
    ownerRenames: () => request<{ items: OwnerRename[] }>('GET', '/owners/requests'),
    decideRename: (id: number, approve: boolean) => request<{ ok: true }>('POST', `/owners/requests/${id}`, { decision: approve ? 'approve' : 'reject' }),
    accessRequests: (status: string, page = 0) => request<{ items: AccessRequest[]; total: number }>('GET', '/access-requests', undefined, { status, page }),
    answerAccess: (id: number, approve: boolean) => request<{ ok: true }>('POST', `/access-requests/${id}`, { decision: approve ? 'approve' : 'decline' }),
    dashboard: (days = 30, scope?: { broker?: string; team?: string; from?: string; to?: string }) => {
      const hasScope = Boolean(scope?.broker || scope?.team);
      return request<DashboardData>('GET', '/dashboard', undefined, { days, ...scope, strictScope: hasScope ? '1' : undefined });
    },
    teamNotificationPolicy: () => request<TeamNotificationPolicy>('GET', '/team/notification-policy'),
    saveTeamNotificationPolicy: (kinds: Record<string, TeamPolicyChange | null>) => request<TeamNotificationPolicy>('PUT', '/team/notification-policy', { kinds }),
    setTeamStyle: (style: ApiWorkspace['teamStyle']) => request<{ ok: true; style: ApiWorkspace['teamStyle'] }>('POST', '/team/style', { style }),
    pricePerM2: () => request<{ minUnits: number; items: PriceRow[] }>('GET', '/insights/prices'),
    winLoss: (days = 30, range?: { from?: string; to?: string }) => request<WinLossData>('GET', '/insights/winloss', undefined, { days, ...range }),
    report: (text: string, extra?: { type?: 'bug' | 'suggestion' | 'request'; device?: Record<string, unknown> }) => request<{ ok: true; id: number }>('POST', '/report', { text, ...(extra ?? {}) }),
    telegramLink: () => request<{ url: string }>('POST', '/me/telegram-link'),
    setLang: (lang: Lang) => request<{ ok: true; lang: Lang }>('POST', '/me/lang', { lang }),
    setEmail: (email: string | null) => request<{ ok: true; email: string | null }>('POST', '/me/email', { email }),
    deals: (status?: string, page = 0, opts?: DealsFilterOpts) =>
      request<DealsData>('GET', '/deals', undefined, {
        status,
        page,
        ...(opts
          ? {
              from: opts.from,
              to: opts.to,
              broker: opts.brokerId,
              closedOnly: opts.closedOnly ? '1' : undefined,
              brokerRole: opts.brokerRole,
              dealType: opts.dealType,
              closingScope: opts.closingScope,
              booked: opts.bookedOnly ? "1" : undefined,
              share: opts.shareOnly ? "1" : undefined,
              market: opts.market,
              area: opts.area,
              source: opts.source,
              summary: opts.summary ? '1' : undefined,
            }
          : {}),
      }),
    dealReport: (report: 'recent' | 'last', week?: number, page = 0) => request<DealsData>('GET', '/deals', undefined, { report, week, page }),
    dealDetail: (ref: string) => request<{ deal: Row }>('GET', `/deals/${encodeURIComponent(ref)}`),
    dealStatus: (ref: string, status: string, version?: number, signing?: { commission?: string; markSold?: boolean; confirm?: boolean; confirm_duplicate?: string; confirm_lead_second_unit?: string }) => request<{ ok: true }>('POST', `/deals/${ref}/status`, { status, version, ...signing }),
    commissions: (kind: 'resale' | 'developers', status?: string, page = 0, o: { developer?: string; overdue?: boolean; period?: 'month' | 'week' | 'all'; from?: string; to?: string; tracked?: boolean } = {}) =>
      request<CommissionsData>('GET', '/commissions', undefined, { kind, status, page, developer: o.developer, overdue: o.overdue ? '1' : undefined, period: o.period, from: o.from, to: o.to, tracked: o.tracked ? "1" : undefined }),
    commissionMoney: (period: 'month' | 'week' | 'all' = 'month', o: CommissionMoneyFilter = {}) => request<CommissionMoneyData>('GET', '/commissions/money', undefined, { period, ...o }),
    commission: (id: string) => request<{ commission: Row }>('GET', `/commissions/${id}`),
    commissionMove: (id: string, body: Row) => request<{ ok: true }>('POST', `/commissions/${id}`, body),
    sources: (f: { days?: string; from?: string; to?: string } = {}) => request<SourcesData>('GET', '/sources', undefined, { days: f.days === 'custom' ? undefined : f.days, from: f.from, to: f.to }),
    campaigns: () => request<{ items: Campaign[]; platforms: string[] }>('GET', '/campaigns'),
    /** The running campaigns a broker can pick on a lead (no cost). */
    campaignPick: () => request<{ items: { id: string; name: string; platform: string }[] }>('GET', '/campaigns/pick'),
    campaignReport: (f: CampaignFilters = {}) => request<CampaignReport>('GET', '/campaigns/report', undefined, { from: f.from, to: f.to, platform: f.platforms?.join(','), campaign: f.campaignIds?.join(',') }),
    campaignDetail: (id: string) => request<CampaignDetail>('GET', `/campaigns/${id}`),
    createCampaign: (b: CampaignInput) => request<{ ok: true; campaign: Campaign }>('POST', '/campaigns', b),
    updateCampaign: (id: string, b: CampaignInput) => request<{ ok: true; campaign: Campaign }>('POST', `/campaigns/${id}`, b),
    deleteCampaign: (id: string) => request<{ ok: true }>('DELETE', `/campaigns/${id}`),
    /** Reads a pasted portal message (managers and the owner): nothing is saved. 422 when it is not a portal enquiry. */
    readPortalEnquiry: (message: string) => request<{ ok: true } & PortalEnquiryRead>('POST', '/portal-enquiries/read', { message }),
    /** Keeps a portal enquiry; with phone + brokerId it also becomes a lead. */
    savePortalEnquiry: (b: { message: string; phone?: string; brokerId?: string }) => request<{ id: string; deduped: boolean; assigned: boolean; leadRef: string | null; outcome?: string }>('POST', '/portal-enquiries', b),
    portalEnquiries: () => request<{ items: Row[] }>('GET', '/portal-enquiries'),
    assignEnquiry: (id: string, b: { phone: string; brokerId?: string }) => request<{ ok: true; outcome: string }>('POST', `/portal-enquiries/${id}/assign`, b),
    linkEnquiry: (id: string, unitCode: string) => request<{ ok: true }>('POST', `/portal-enquiries/${id}/link`, { unitCode }),
    openedLinks: (status?: string, page?: number, q?: string, days?: number, leadRef?: string) => request<{ rows: Row[]; total: number; pages: number; page: number }>('GET', '/opened-links', undefined, { status, page, q, days, leadRef }),
    sentLinkHistory: (filters: SentLinkFilters = {}, signal?: AbortSignal) => request<SentLinkPage>('GET', '/opened-links', undefined, { unified: 1, ...filters }, signal),
    revokeLink: (hash: string) => request<{ ok: true }>('POST', `/opened-links/${encodeURIComponent(hash)}/revoke`, {}),
    linkOpens: (hash: string, unified?: boolean) => request<{ opens: LinkOpen[] }>('GET', `/opened-links/${encodeURIComponent(hash)}/opens`, undefined, { unified: unified ? 1 : undefined }),
    catalogue: (c: CatalogueQuery = {}) => request<CatalogueList>('GET', '/catalogue', undefined, { q: c.q, page: c.page, pl: c.place, f: c.features?.length ? c.features : undefined, dev: c.developer, bed: c.bed, max: c.max, archived: c.archived ? 1 : undefined }),
    /** The catalogue box's developers and projects (the answer also carries places and features, as the website's). */
    catalogueSearch: (q: string) => request<{ items: CatalogueBoxItem[] }>('GET', '/catalogue/search-box', undefined, { q }),
    project: (id: string) => request<ProjectDetail>('GET', `/catalogue/projects/${id}`),
    /** A pasted launch message read for the add-project form: free, no AI, nothing saved. */
    readProject: (text: string) => request<ProjectRead>('POST', '/catalogue/projects/read', { text }),
    /** Photos of a project (up to 10, all shared; no AI). The API twin of the website's `doc` upload. */
    projectPhotos: (id: string, photos: UploadFile[]) => {
      const form = new FormData();
      for (const p of photos) form.append('doc', p as unknown as Blob);
      return request<{ ok: true; added?: number }>('POST', `/catalogue/projects/${id}/photos`, form);
    },
    /** The explicit gallery upload. `sort` spends pages of the month's allowance on the AI sort; errors: OFF, SORT_PDF, ALLOWANCE (with left and needed). */
    projectGallery: (id: string, files: UploadFile[], o: { sort?: boolean; pages?: string } = {}) => {
      const form = new FormData();
      for (const p of files) form.append('doc', p as unknown as Blob);
      if (o.sort) form.append('sort', '1');
      if (o.pages) form.append('pages', o.pages);
      return request<Record<string, unknown>>('POST', `/catalogue/projects/${id}/gallery`, form);
    },
    projectImageRole: (id: string, imageId: string, role: ProjectImageRole) => request<Record<string, unknown>>('POST', `/catalogue/projects/${id}/gallery/${imageId}`, { role }),
    deleteProjectImage: (id: string, imageId: string) => request<Record<string, unknown>>('POST', `/catalogue/projects/${id}/gallery/${imageId}/delete`, {}),
    /** Developers of the agency, then global names, that match what is typed. */
    developerSuggest: (q: string) => request<{ items: DeveloperPick[] }>('GET', '/catalogue/developers/suggest', undefined, { q }),
    archiveProject: (id: string, archived: boolean) => request<{ ok: true }>('POST', `/catalogue/projects/${id}/archive`, { archived }),
    library: (q?: string, page = 0) => request<{ items: Row[]; pages: number }>('GET', '/library', undefined, { q, page }),
    useLibrary: (id: string) => request<{ ok: true; projectId: string }>('POST', `/library/${id}/use`, {}),
    recentComparisons: () => request<{ items: { token_hash: string; codes: string[]; open_count: number; created_at: string; answers?: ShortlistAnswer[] }[] }>('GET', '/compare'),
    compare: (codes: string[], lang: 'ar' | 'en', lead?: string) => request<{ url: string; codes: string[] }>('POST', '/compare', { codes, lang, ...(lead ? { lead } : {}) }),
    plan: () => request<{ allowance: PlanAllowance; payTo: { instapay: string; bank: string }; limits: Row; payments: Row[]; requests: Row[]; referral: Row | null; canPay: boolean; canBuyCredits?: boolean; managerCanRenewPlan?: boolean; managerCanBuyCredits?: boolean; paymentChoices?: PaymentChoice[] }>('GET', '/plan'),
    planPay: (body: PlanPayBody) => request<{ ok: true; payment: Row }>('POST', '/plan/pay', body),
    iapSync: () => request<IapSyncResult>('POST', '/plan/iap-sync', {}),
    updateBillingPermissions: (body: { managerCanRenewPlan?: boolean; managerCanBuyCredits?: boolean }) => request<{ ok: true; permissions: { managerCanRenewPlan: boolean; managerCanBuyCredits: boolean } }>('POST', '/agency/billing-permissions', body),
    creditRequest: (credits: number, note: string) => request<{ ok: true }>('POST', '/plan/credit-request', { credits, note }),
    searchCredits: () => request<SearchCredits>('GET', '/search/credits'),
    usage: (signal?: AbortSignal) => request<{ allowance: PlanAllowance; ai?: AiUsage; creditActions?: { action: string; label_ar: string; label_en: string; credits: number }[] }>('GET', '/usage', undefined, undefined, signal),
    saveAiLimits: (body: { mode: 'pool' | 'per_user'; defaultCredits: string; overrides: Record<string, string> }) => request<{ ai: AiUsage }>('POST', '/usage/ai-limits', body),
    setManagersCanEditAi: (allowed: boolean) => request<{ ai: AiUsage }>('POST', '/usage/ai-limits/managers', { allowed }),
    fx: () => request<{ rates: Record<string, string | null>; missing: string[] }>('GET', '/fx'),
    saveFx: (body: { USD: string; EUR: string; referenceCurrency?: string; referenceRate?: string }) => request<{ rates: Record<string, string | null> }>('POST', '/fx', body),
    platformToday: (signal?: AbortSignal) => request<OwnerToday>('GET', '/platform/today', undefined, undefined, signal),
    platformAgencies: (filter: OwnerAgencyFilter = 'all', q = '', signal?: AbortSignal) => request<OwnerAgencies>('GET', '/platform/agencies', undefined, { filter, q }, signal),
    platformAgencyInsight: (id: string, signal?: AbortSignal) => request<{ insight: OwnerAgencyInsight }>('GET', `/platform/agencies/${encodeURIComponent(id)}`, undefined, undefined, signal),
    platformAgencyDo: (id: string, path: string, body: Record<string, unknown> = {}) => request<{ ok: true }>('POST', `/platform/agencies/${encodeURIComponent(id)}/${path}`, body),
    platformPaymentDo: (id: string, action: 'undo' | 'refund' | 'reopen') => request<{ ok: true }>('POST', `/platform/payments/${encodeURIComponent(id)}/${action}`, {}),
    platformService: (signal?: AbortSignal) => request<OwnerService>('GET', '/platform/service', undefined, undefined, signal),
    platformSaveService: (body: { maintenance: boolean; message: string; minAppVersion: string }) => request<{ ok: true }>('POST', '/platform/service', body),
    platformMoney: (signal?: AbortSignal) => request<OwnerMoney>('GET', '/platform/money', undefined, undefined, signal),
    platformGrowth: (signal?: AbortSignal) => request<OwnerGrowth>('GET', '/platform/growth', undefined, undefined, signal),
    platformQuality: (signal?: AbortSignal) => request<OwnerQuality>('GET', '/platform/quality', undefined, undefined, signal),
    platformProblems: (state: 'open' | 'closed', kind: OwnerProblemKind, signal?: AbortSignal) => request<OwnerProblems>('GET', '/platform/problems', undefined, { state, kind }, signal),
    platformProblemState: (key: string, state: OwnerProblemState, reply?: string) => request<{ ok: true }>('POST', '/platform/problems/state', { key, state, ...(reply ? { reply } : {}) }),
    platformSettings: (signal?: AbortSignal) => request<OwnerSettings>('GET', '/platform/settings', undefined, undefined, signal),
    /** Only the targets sent change; null clears one. */
    platformTargets: (body: OwnerTargets) => request<{ ok: true }>('POST', '/platform/targets', body),
    platformWhatsappAuth: (body: { enabled?: boolean; allowOverCap?: boolean }) => request<{ ok: true }>('POST', '/platform/whatsapp-auth', body),
    platformAgencyTest: (id: string, on: boolean) => request<{ ok: true }>('POST', `/platform/agencies/${id}/test`, { on }),
    platformAgencySource: (id: string, source: SignupSource | null) => request<{ ok: true }>('POST', `/platform/agencies/${id}/source`, { source }),
    platformAgencyPlan: (id: string, body: OwnerPlanChange) => request<{ ok: true }>('POST', `/platform/agencies/${id}/plan`, body),
    platformAgencyExtend: (id: string, body: OwnerExtend) => request<{ ok: true; paidUntil: string; payment: Row }>('POST', `/platform/agencies/${id}/extend`, body),
    platformDeletions: (signal?: AbortSignal) => request<{ items: OwnerDeletion[] }>('GET', '/platform/deletions', undefined, undefined, signal),
    platformDeletionDone: (id: string) => request<{ ok: true }>('POST', `/platform/deletions/${id}/done`, {}),
    platformPaymentChannels: (body: { sms: boolean; telegram: boolean }) => request<{ ok: true }>('POST', '/platform/payment-channels', body),
    platformConfirmPayment: (id: string, received?: number, allowShort?: boolean) => request<{ ok: true; payment: Row }>('POST', `/platform/payments/${id}/confirm`, { received, ...(allowShort ? { allowShort } : {}) }),
    platformRejectPayment: (id: string, reason: string) => request<{ ok: true }>('POST', `/platform/payments/${id}/reject`, { reason }),
    platformApprovals: (signal?: AbortSignal) => request<OwnerApprovals>('GET', '/platform/approvals', undefined, undefined, signal),
    platformDecide: (kind: 'signups' | 'credit-requests' | 'referrals', id: string | number, decision: 'approve' | 'reject') => request<{ ok: true; url?: string | null }>('POST', `/platform/${kind}/${id}/${decision}`, {}),
    platformGrantCredits: (id: string, credits: number) => request<{ ok: true }>('POST', `/platform/agencies/${encodeURIComponent(id)}/credits`, { credits }),
    platformAddSeats: (id: string, seats: number) => request<{ ok: true; extraSeats: number; amountEgp: number }>('POST', `/platform/agencies/${encodeURIComponent(id)}/seats`, { seats }),
    platformCancelPayment: (id: string) => request<{ ok: true; payment: Row }>('POST', `/platform/payments/${id}/cancel`, {}),
    platformAgency: (id: string, action: 'suspend' | 'resume') => request<{ ok: boolean }>('POST', `/platform/agencies/${id}/${action}`, {}),
    platformSignup: (open: boolean) => request<{ ok: true }>('POST', '/platform/signup', { open }),
    platformAnnounce: (title: string, body: string) => request<{ ok: true; sent: number }>('POST', '/platform/announce', { title, body }),
    platformNewAgency: (b: { agency: string; ownerName: string; ownerPhone: string; plan: NewAgencyPlan }) => request<{ ok: true; url: string | null }>('POST', '/platform/agencies', b),
    activityLog: (page = 0) => request<{ items: ActivityRow[]; more: boolean }>('GET', '/activity-log', undefined, { page }),
    /** Moves a lead to a broker of the team, or back to the managers with null. */
    assignLead: (ref: string, version: number, brokerId: string | null, note?: string) => {
      const trimmed = note?.trim();
      return request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/assign`, { version, brokerId, ...(trimmed ? { note: trimmed } : {}) });
    },
    leadContacted: (ref: string, version: number, outcome?: CallOutcome) => request<{ lead: ApiLead; undoEventId?: string | null }>('POST', `/leads/${encodeURIComponent(ref)}/contacted`, { version, outcome }),
    leadOffers: (ref: string) => request<{ items: LeadOffer[]; suggestStage: LeadStage | null }>('GET', `/leads/${encodeURIComponent(ref)}/offers`),
    addLeadOffer: (ref: string, body: { amount: string; by: LeadOffer['by']; validUntil?: string; deposit?: string; unit?: string; requestId: string }) => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/offers`, body),
    answerLeadOffer: (ref: string, id: string, status: 'accepted' | 'declined') => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/offers/${encodeURIComponent(id)}`, { status }),
    undoLeadAction: (ref: string, eventId: string) => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/undo`, { eventId }),
    claimLead: (ref: string, version: number) => request<{ lead: ApiLead }>('POST', `/leads/${encodeURIComponent(ref)}/claim`, { version }),
    ask: (question: string) => request<AskAnswer>('POST', '/ask', { question, ...voice(question) }),
    unitStatus: (code: string, status: 'active' | 'sold' | 'archived') => request<{ ok: true; status: string }>('POST', `/units/${encodeURIComponent(code)}/status`, { status }),
    editColleagueUnit: (code: string, body: { version: number; price?: number; description?: string; status?: UnitStatus }) => request<{ ok: true }>('PATCH', `/units/${encodeURIComponent(code)}/colleague`, body),
    unitDelete: (code: string) => request<{ ok: true }>('POST', `/units/${encodeURIComponent(code)}/delete`, {}),
    unitRestore: (code: string) => request<{ ok: true; code: string }>('POST', `/units/${encodeURIComponent(code)}/restore`, {}),
    unitLease: (code: string) => request<{ rent: boolean; canWrite?: boolean; lease: { startDate: string; months: number; rent: number | null; increasePct: number | null; tenantName: string | null; tenantPhone?: string | null; remind: boolean; done?: boolean; end?: string; canManage?: boolean; dealCancelled?: boolean; history?: { startDate: string; months: number; rent: number | null; tenantName: string | null }[] } | null }>('GET', `/units/${encodeURIComponent(code)}/lease`),
    createDeal: (b: Record<string, string>) => request<{ ok: true; ref: string; duplicate: boolean }>('POST', '/deals', b),
    dealMoney: (ref: string) => request<DealMoneyData>('GET', `/deals/${encodeURIComponent(ref)}/money`),
    cashActivity: (metric: 'received' | 'paid', from: string, to: string, offset = 0) =>
      request<{ items: { id: string; ref: number; day: string; currency: string; amount: string }[]; more: boolean }>('GET', '/deals/cash-activity', undefined, { metric, from, to, offset }),
    dealMoneySummary: () => request<DealMoneySummary>('GET', '/deals/money-summary', undefined, { scope: 'group' }),
    setOwnMoneyTarget: (details: { deals: string; commission: string }) => request<{ ok: true }>('POST', '/deals/money-summary/target', details),
    dealFinanceDefaults: () => request<DealFinanceDefaults>('GET', '/deals/finance-defaults'),
    saveDealFinanceDefaults: (body: Record<string, string>) => request<{ ok: true }>('POST', '/deals/finance-defaults', body),
    dealMoneyCommand: (ref: string, body: Record<string, string>) => request<{ ok: true }>('POST', `/deals/${encodeURIComponent(ref)}/money`, body),
    correctDeal: (ref: string, b: { commission?: string; buyer_commission?: string; seller_commission?: string; price?: string; external?: string; version?: number }) => request<{ ok: true }>('POST', `/deals/${encodeURIComponent(ref)}/correct`, b),
    savedSearches: () => request<{ items: { id: string; name: string; total: number; fresh: number; alerts?: boolean }[]; max: number; max_alerts?: number }>('GET', '/saved-searches'),
    saveSearch: (f: string, name: string, alerts = false) => request<{ ok: true; id: string; alertsBlocked?: string[] }>('POST', '/saved-searches', { f, name, ...(alerts ? { alerts: true } : {}) }),
    savedSearch: (id: string) => request<{ name: string; total: number; items: ApiUnitListItem[] }>('GET', `/saved-searches/${id}`),
    renameSavedSearch: (id: string, name: string) => request<{ ok: true; name: string }>('POST', `/saved-searches/${id}/rename`, { name }),
    deleteSavedSearch: (id: string) => request<{ ok: true }>('POST', `/saved-searches/${id}/delete`, {}),
    saveDeveloper: (b: Record<string, string>, id?: string) => request<{ ok: true; id: string | null }>('POST', id ? `/catalogue/developers/${id}` : '/catalogue/developers', b),
    savePhase: (projectId: string, b: PhaseInput) => request<{ ok: true; id: string | null }>('POST', `/catalogue/projects/${projectId}/phases`, b),
    deletePhase: (projectId: string, phaseId: string) => request<{ ok: true }>('POST', `/catalogue/projects/${projectId}/phases/${phaseId}/delete`, {}),
    savePlan: (projectId: string, b: PlanInput) => request<{ ok: true; id: string | null }>('POST', `/catalogue/projects/${projectId}/plans`, b),
    approvePlan: (projectId: string, planId: string) => request<{ ok: true }>('POST', `/catalogue/projects/${projectId}/plans/${planId}/approve`, {}),
    deletePlan: (projectId: string, planId: string) => request<{ ok: true }>('POST', `/catalogue/projects/${projectId}/plans/${planId}/delete`, {}),
    leadExport: (ref: string) => request<SharedFile>('GET', `/leads/${encodeURIComponent(ref)}/export`),
    leadCalendar: (ref: string) => request<SharedFile>('GET', `/leads/${encodeURIComponent(ref)}/viewing.ics`),
    notificationLog: (q: { page?: number; person?: string; from?: string; to?: string } = {}) => request<NotificationLog>('GET', '/notifications/log', undefined, { ...q }),
    market: () => request<MarketData>('GET', '/market'),
    catalogueUpdates: () => request<{ items: CatalogueUpdate[] }>('GET', '/catalogue/updates'),
    readCatalogueUpdate: (text: string) => request<{ update: CatalogueUpdate }>('POST', '/catalogue/updates', { text }),
    applyCatalogueUpdate: (id: string) => request<{ update: CatalogueUpdate; changed: number }>('POST', `/catalogue/updates/${id}/apply`, {}),
    discardCatalogueUpdate: (id: string) => request<{ ok: true }>('POST', `/catalogue/updates/${id}/discard`, {}),
    undoCatalogueUpdate: (id: string) => request<{ ok: true; restored: number; skipped: number }>('POST', `/catalogue/updates/${id}/undo`, {}),
    priceSheets: (projectId: string) => request<PriceSheetList>('GET', `/catalogue/projects/${projectId}/sheets`),
    priceSheet: (projectId: string, sheetId: string) => request<{ sheet: PriceSheetDetail }>('GET', `/catalogue/projects/${projectId}/sheets/${sheetId}`),
    applyPriceSheet: (projectId: string, sheetId: string, sold: string[]) => request<{ ok: true; created: number; updated: number; sold: number }>('POST', `/catalogue/projects/${projectId}/sheets/${sheetId}/apply`, { sold }),
    discardPriceSheet: (projectId: string, sheetId: string) => request<{ ok: true }>('POST', `/catalogue/projects/${projectId}/sheets/${sheetId}/discard`, {}),
    saveProject: (b: Record<string, string | string[]>, id?: string) => request<{ ok: true; id: string | null }>('POST', id ? `/catalogue/projects/${id}` : '/catalogue/projects', b),
    uploadLogo: (file: UploadFile) => {
      const form = new FormData();
      form.append('logo', file as unknown as Blob);
      return request<{ ok: true; url: string }>('POST', '/settings/logo', form);
    },
    /** The signed-in broker's own profile photo (multipart field "photo", jpeg/png/webp up to 2 MB). */
    uploadAvatar: (file: UploadFile) => {
      const form = new FormData();
      form.append('photo', file as unknown as Blob);
      return request<{ avatarUrl: string }>('PUT', '/me/avatar', form);
    },
    deleteAvatar: () => request<{ avatarUrl: null }>('DELETE', '/me/avatar'),
    removeLogo: () => request<{ ok: true }>('POST', '/settings/logo/remove', {}),
    leases: (soon = false, expired = false, offset?: number, scope?: HomeScope, unassigned?: boolean, who: { broker?: string; team?: string } = {}) => request<{ items: LeaseRow[]; nextOffset?: number | null }>('GET', '/leases', undefined, { soon: soon ? '1' : undefined, expired: expired ? '1' : undefined, offset, scope, unassigned: unassigned ? '1' : undefined, ...who }),
    leaseAssignees: () => request<{ items: { id: string; name: string; role: string; away: boolean; me: boolean; leases: number; open_leads: number }[] }>('GET', '/leases/assignees'),
    assignLeases: (body: { codes: string[] } & ({ brokerId: string } | { distribute: true })) => request<{ assigned: number; kept?: number }>('POST', '/leases/assign', body),
    addLeaseNote: (code: string, note: string) => request<{ ok: true }>('POST', `/units/${encodeURIComponent(code)}/lease/note`, { note }),
    unitLeaseDone: (code: string, kind: 'renewed' | 'leaving' | 'relist') => request<{ ok: true }>('POST', `/units/${encodeURIComponent(code)}/lease/done`, { kind }),
    extendLease: (code: string, end: string, months: number) => request<{ ok: true }>('POST', `/units/${encodeURIComponent(code)}/lease/extend`, { months, end }),
    dismissLease: (code: string, end: string, note: string) => request<{ ok: true }>('POST', `/units/${encodeURIComponent(code)}/lease/done`, { kind: 'dismissed', note, end }),
    unitLeaseContacts: (code: string, party?: 'tenant' | 'owner') => request<{ tenant: { name: string | null; ref: string | null; phone: string } | null; owner: { name: string | null; phone: string } | null; notes?: { note: string; at: string; by: string | null }[] }>('GET', `/units/${encodeURIComponent(code)}/lease/contacts`, undefined, { party }),
    saveUnitLease: (code: string, l: { dealId?: string; startDate: string; months: string; rent: string; increasePct: string; tenantName: string; tenantPhone?: string } | { remove: true }) => request<{ ok: true }>('POST', `/units/${encodeURIComponent(code)}/lease`, l),
    unitPrivate: (code: string) => request<{ pin: string; unitNo: string; address: string }>('GET', `/units/${encodeURIComponent(code)}/private`),
    saveUnitPrivate: (code: string, p: { pin: string; unitNo: string; address: string }) => request<{ ok: true }>('POST', `/units/${encodeURIComponent(code)}/private`, p),
    unitFlyer: (code: string, theme: 'dark' | 'light' = 'dark', unbranded = false, lang?: Lang) => request<{ url: string }>('POST', `/units/${encodeURIComponent(code)}/flyer`, { theme, unbranded, ...(lang ? { lang } : {}) }),
    /** Photos of an existing unit: new files to add, ids to remove, and the order of the kept ones (first is the cover). */
    /** One-time links so each photo goes straight to storage; then send the returned keys as photoKeys. */
    photoUploadLinks: (count: number) => request<{ uploads: PhotoUploadLink[]; expires_in: number }>('POST', '/units/photo-upload', { count }),
    unitPhotos: (code: string, o: { add?: UploadFile[]; remove?: string[]; order?: string[]; photoKeys?: string[]; saveKey?: string }) => {
      const form = new FormData();
      if (o.saveKey) form.append('save_key', o.saveKey);
      if (o.photoKeys?.length) form.append('photo_keys', JSON.stringify(o.photoKeys));
      for (const p of o.add ?? []) form.append('photos', p as unknown as Blob);
      if (o.remove?.length) form.append('remove', JSON.stringify(o.remove));
      if (o.order?.length) form.append('order', JSON.stringify(o.order));
      return request<{ images: UnitImage[]; failed: number }>('POST', `/units/${encodeURIComponent(code)}/photos`, form);
    },
    unitEditFields: (code: string) => request<{ code: string; version: number; updated_at?: string | null; compound?: string | null; compound_en?: string | null; area_id?: number | string | null; subzone_id?: number | string | null; fields: UnitFields }>('GET', `/units/${encodeURIComponent(code)}/edit`),
    saveUnitEdit: (code: string, version: number, fields: UnitFields, saveKey?: string) => request<{ code: string; version: number }>('POST', `/units/${encodeURIComponent(code)}/edit`, { version, fields, ...(saveKey ? { save_key: saveKey } : {}) }),
    /** Was the save with this key stored? Asked once when a save has not answered for 60 seconds. */
    /** The codes a WhatsApp chat's posts write: update, new or taken, in one call (also the AI credit cost of a post). */
    codeCheck: (codes: string[]) => request<CodeCheck>('POST', '/units/code-check', { codes }),
    /** The posts of a WhatsApp chat read by the rules, same reader and mandatory rules as the website: no AI, no credits. */
    chatRead: (posts: string[]) => request<ChatRead>('POST', '/units/chat-read', { posts }),
    /** What each post would do (new, update with its patch, unchanged, other unit, older...): at most 60 per request. */
    chatPlan: (posts: ChatPlanInput[]) => request<{ posts: ChatPlanPost[] }>('POST', '/units/chat-plan', { posts }),
    /** What the agency decided about the posts of a chat in earlier imports. */
    chatDecisions: (chatFp: string) => request<ChatDecisions>('GET', '/units/chat-decisions', undefined, { chat_fp: chatFp }),
    /** Remembers decisions (at most 200 per request). */
    saveChatDecisions: (chatFp: string, items: { post_fp: string; outcome: ChatDecisionOutcome }[]) => request<{ ok: boolean; stored: number }>('PUT', '/units/chat-decisions', { chat_fp: chatFp, items }),
    /** Forgets the decisions about some posts (restore), or about the whole chat when no posts are given. */
    forgetChatDecisions: (chatFp: string, postFps?: string[]) => request<{ ok: boolean; removed: number }>('DELETE', '/units/chat-decisions', { chat_fp: chatFp, ...(postFps ? { post_fps: postFps } : {}) }),
    unitSaveStatus: (key: string) => request<{ saved: boolean; code?: string }>('GET', '/units/save-status', undefined, { key }),
    placeSuggest: (q: string) => request<{ items: PlaceSuggestion[] }>('GET', '/places/suggest', undefined, { q }),
    /** The box's suggestions: places first, then features. */
    placeBox: (q: string, lang: 'ar' | 'en', scope?: 'areas') => request<{ items: BoxItem[] }>('GET', '/places/box', undefined, { q, lang, scope }),
    /** What a pasted message names: one place and its features. No AI, no credits. */
    placeBoxResolve: (text: string) => request<BoxResolve>('POST', '/places/box/resolve', { text }),
    placeList: (since?: string) => request<PlaceListReply>('GET', '/places/list', undefined, since ? { since } : undefined),
    unitCompounds: (q: string) => request<{ items: { name: string; n: number }[] }>('GET', '/units/compounds', undefined, { q }),
    paymentSource: (q: { unit?: string; project?: string; lead?: string }, signal?: AbortSignal) => request<PaymentSource>('GET', '/payment/source', undefined, q, signal),
    /** The server's numbers and which options fall outside the developer's limits (one list per option). */
    paymentQuote: (b: { unit?: string; project?: string; price?: number; options: PaymentOptionRequest[] }, signal?: AbortSignal) => request<{ results: (PaymentOutcome | null)[]; exceptions: PaymentOfferReason[][] }>('POST', '/payment/quote', b, undefined, signal),
    paymentResaleFill: (unit: string) => request<{ ok: true }>('POST', '/payment/resale-fill', { unit }),
    createPaymentOffer: (b: PaymentOfferRequest) => request<{ offer: PaymentOffer }>('POST', '/payment/offers', b),
    paymentOffers: (f: PaymentOfferFilters = {}, signal?: AbortSignal) => request<{ items: PaymentOffer[]; waiting: number; total: number; page: number }>('GET', '/payment/offers', undefined, { ...f }, signal),
    paymentOffer: (id: string, signal?: AbortSignal) => request<{ offer: PaymentOffer }>('GET', `/payment/offers/${encodeURIComponent(id)}`, undefined, undefined, signal),
    approvePaymentOffer: (id: string) => request<unknown>('POST', `/payment/offers/${encodeURIComponent(id)}/approve`, {}),
    declinePaymentOffer: (id: string, note: string) => request<unknown>('POST', `/payment/offers/${encodeURIComponent(id)}/decline`, { note }),
    revokePaymentOffer: (id: string) => request<unknown>('POST', `/payment/offers/${encodeURIComponent(id)}/revoke`, {}),
    /** The client's link and the WhatsApp text; the server refuses (403 needs_approval) an offer not yet approved. */
    sendPaymentOffer: (id: string, commission?: string, currency?: string) => request<{ url: string; message: string; wa_url: string }>('POST', `/payment/offers/${encodeURIComponent(id)}/send`, commission === undefined ? {} : { commission, commission_currency: currency }),
    budgetFit: (q: BudgetFitQuery, signal?: AbortSignal) => request<BudgetFitResults>('GET', '/payment/fit', undefined, { ...q }, signal),
    unitAccessRequest: (code: string) => request<{ ok: true; already: boolean; access: 'granted' | 'pending' }>('POST', `/units/${encodeURIComponent(code)}/access-request`, {}),
    // Support tickets (public login-page help, authenticated broker, and platform owner desk).
    supportCreatePublic: (b: { phone: string; email?: string; subject?: string; body: string; platform?: 'android' | 'ios' | 'web' | 'login' }) =>
      request<{ ok: true }>('POST', '/support/public', b),
    supportList: (p: { status?: SupportStatus; limit?: number; offset?: number } = {}, signal?: AbortSignal) =>
      request<SupportListResponse>('GET', '/support', undefined, { ...p }, signal),
    supportCreate: (b: { subject?: string; category?: SupportCategory; body: string; platform?: 'android' | 'ios' | 'web'; appVersion?: string; attachmentBase64?: string; attachmentMime?: string }) =>
      request<{ ok: true; ticket: SupportTicket }>('POST', '/support', b),
    supportGet: (id: number | string, signal?: AbortSignal) =>
      request<SupportTicketDetail>('GET', `/support/${encodeURIComponent(String(id))}`, undefined, undefined, signal),
    supportReply: (id: number | string, b: { body: string; attachmentBase64?: string; attachmentMime?: string }) =>
      request<{ ok: true; ticket: SupportTicket; message: SupportMessage }>('POST', `/support/${encodeURIComponent(String(id))}/reply`, b),
    platformSupportSummary: (signal?: AbortSignal) =>
      request<SupportSummary>('GET', '/platform/support/summary', undefined, undefined, signal),
    platformSupportTrends: (period: SupportTrendPeriod, signal?: AbortSignal) =>
      request<SupportTrends>('GET', '/platform/support/trends', undefined, { period }, signal),
    platformSupportAutocomplete: (q: string, signal?: AbortSignal) =>
      request<{ items: SupportAutocompleteItem[] }>('GET', '/platform/support/autocomplete', undefined, { q }, signal),
    platformSupportList: (p: { status?: SupportStatus | 'all'; label?: string; q?: string; overdue?: boolean; limit?: number; offset?: number } = {}, signal?: AbortSignal) =>
      request<SupportListResponse>('GET', '/platform/support', undefined, { status: p.status, label: p.label, q: p.q, overdue: p.overdue ? '1' : undefined, limit: p.limit, offset: p.offset }, signal),
    platformSupportGet: (id: number | string, signal?: AbortSignal) =>
      request<SupportTicketDetail>('GET', `/platform/support/${encodeURIComponent(String(id))}`, undefined, undefined, signal),
    platformSupportReply: (id: number | string, b: { body: string; status?: SupportStatus }) =>
      request<{ ok: true; ticket: SupportTicket; message: SupportMessage }>('POST', `/platform/support/${encodeURIComponent(String(id))}/reply`, b),
    platformSupportUpdate: (id: number | string, b: { status?: SupportStatus; labels?: string[]; snoozedUntil?: string | null }) =>
      request<{ ok: true; ticket: SupportTicket }>('PATCH', `/platform/support/${encodeURIComponent(String(id))}`, b),
  };
}
export type ApiClient = ReturnType<typeof createApiClient>;

/** Where a WhatsApp code request stands. `trial_used`, `phone_taken` and `closed` are sign-up only. */
export type WaStatus = 'pending' | 'mismatch' | 'code_sent' | 'not_found' | 'capped' | 'send_failed' | 'too_many' | 'locked' | 'expired' | 'trial_used' | 'phone_taken' | 'closed';
export type NotifyChannel = 'both' | 'telegram' | 'web' | 'app' | 'whatsapp';
export interface TeamPolicyKind { kind: string; label: { ar: string; en: string }; urgent: boolean; on: boolean | null; channel: NotifyChannel | null; frequency: NotifyFrequency | null; lock: 'owner' | 'manager' | null; mayChange: boolean }
export interface TeamNotificationPolicy { kinds: TeamPolicyKind[] }
export interface TeamPolicyChange { on?: boolean; channel?: NotifyChannel; frequency?: NotifyFrequency; lock?: boolean }
export type NotifyFrequency = 'immediate' | 'hourly' | 'daily';
export interface NotifyKind { label: { ar: string; en: string }; on: boolean; channel: NotifyChannel; frequency: NotifyFrequency; locked: 'owner' | 'manager' | null; urgent: boolean }
export interface NotificationSettings { agencyUnitChecks?: { enabled: boolean; locked: boolean }; kinds: Record<string, NotifyKind>; reminderMinutes: number[]; quiet: { enabled: boolean; start: number; end: number }; telegramLinked: boolean; browserPushCount?: number }
export interface NotificationSettingsInput { agencyUnitChecks?: boolean; kinds: Record<string, { on?: boolean; channel?: NotifyChannel; frequency?: NotifyFrequency }>; reminderMinutes: number[]; quiet: { enabled: boolean; start: number; end: number } }
