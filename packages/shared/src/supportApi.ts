/**
 * Support ticket threads (broker, public login-page help, and platform owner support desk).
 */
export const SUPPORT_CATEGORIES = ['bug', 'suggestion', 'billing', 'login', 'other'] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const SUPPORT_STATUSES = ['open', 'waiting_user', 'snoozed', 'resolved'] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const SUPPORT_STARTER_LABELS = ['bug', 'suggestion', 'billing', 'login', 'urgent'] as const;

export type SupportTrendPeriod = 'weekly' | 'monthly' | 'yearly';

export interface SupportTicket {
  id: number;
  subject: string;
  category: SupportCategory;
  status: SupportStatus;
  labels: string[];
  platform: 'web' | 'android' | 'ios' | 'login' | null;
  appVersion: string | null;
  source: 'in_app' | 'web' | 'login_page';
  unanswered: boolean;
  overdue: boolean;
  hasUnreadReply: boolean;
  lastMessageAt: string;
  lastUserMessageAt: string | null;
  lastOwnerReplyAt: string | null;
  firstOwnerReplyAt: string | null;
  snoozedUntil: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
  lastPreview?: string | null;
  // Owner-only context fields:
  agencyId?: string | null;
  agencyName?: string | null;
  agencyPlan?: string | null;
  brokerId?: string | null;
  brokerName?: string | null;
  brokerRole?: string | null;
  brokerPhone?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  isMatchedAccount?: boolean;
}

export interface SupportMessage {
  id: number;
  ticketId: number;
  senderRole: 'user' | 'owner';
  senderName: string | null;
  body: string;
  hasAttachment: boolean;
  attachmentMime: string | null;
  attachmentUrl: string | null;
  attachmentApiUrl: string | null;
  createdAt: string;
}

export interface SupportPastTicket {
  id: number;
  subject: string;
  status: SupportStatus;
  category: SupportCategory;
  createdAt: string;
  lastMessageAt: string;
}

export interface SupportTicketDetail {
  ticket: SupportTicket;
  messages: SupportMessage[];
  pastTickets?: SupportPastTicket[];
}

export interface SupportListResponse {
  items: SupportTicket[];
  total: number;
  counts?: Partial<Record<SupportStatus | 'all', number>>;
  labels?: string[];
  labelCounts?: Record<string, number>;
}

export interface SupportSummary {
  unanswered: number;
  overdue: number;
  avgFirstReplyMinutes: number | null;
  openTotal: number;
  lateHours: number;
  recentOpen: SupportTicket[];
}

export interface SupportTrendRow {
  label: string;
  opened: number;
  resolved: number;
}

export interface SupportTrends {
  period: SupportTrendPeriod;
  rows: SupportTrendRow[];
}

export interface SupportAutocompleteItem {
  id: number;
  subject: string;
  status: SupportStatus;
  category: SupportCategory;
  source: 'in_app' | 'web' | 'login_page';
  agencyName: string | null;
  brokerName: string | null;
  phone: string | null;
  overdue: boolean;
}
