// Free, on-the-phone reading of client commands typed or said into Search.
import type { Lang, LeadStage } from '@wehdathub/shared';
import { normalizeSearchWords } from './searchCapabilities';

export type LeadCommand = { ref?: string; target?: string; stage?: LeadStage; note?: string; lostReason?: string };

const stages: Record<string, LeadStage> = {
  new: 'new', contacted: 'contacted', interested: 'interested', viewing: 'viewing', showing: 'viewing', negotiation: 'negotiation', won: 'won', lost: 'lost', reservation: 'reservation', eoi: 'reservation', 'future opportunity': 'future_opportunity', future_opportunity: 'future_opportunity', future: 'future_opportunity', junk: 'junk', spam: 'junk',
  جديد: 'new', اتكلمنا: 'contacted', مهتم: 'interested', معاينه: 'viewing', تفاوض: 'negotiation', اتقفلت: 'won', ضاعت: 'lost', 'ما تمتش': 'lost', حجز: 'reservation', 'فرصه مستقبليه': 'future_opportunity', سبام: 'junk', 'غير صالح': 'junk',
};

const NOTE_AND = String.raw`and\s+(?:add\s+)?(?:a\s+)?note|و\s*(?:ضيف|اكتب|سجل)\s+ملاحظ[ةه]|وملاحظ[ةه]`;
const REASON = String.raw`because(?:\s+of)?|reason|بسبب|عشان|علشان|السبب`;
const NOTE = `${NOTE_AND}|add\\s+(?:a\\s+)?note|note|ملاحظ[ةه]`;
const SUFFIX_START = new RegExp(`(?:\\s*[;؛,،]\\s*|\\s+)(?=(?:${NOTE_AND}|${REASON})(?:\\s|:))|\\s*[;؛,،]\\s*(?=(?:${NOTE})(?:\\s|:))`, 'i');
const CLAUSE = new RegExp(`^(?:\\s*[;؛,،]\\s*|\\s+)?(?:(${NOTE})|(${REASON}))(?:\\s*:\\s*|\\s+)`, 'i');
const CLAUSE_END = new RegExp(`\\s*[;؛]|(?:\\s*[,،])?\\s+(?=(?:${NOTE_AND})(?:\\s|:))`, 'i');

const CLIENT_PREFIX = /^(?:lead|client|(?:ال|لل|ل)?(?:عميل|ليد))\s+/i;
const GENERIC = /^(?:the|this|that)?\s*(?:lead|client)$|^(?:ال|لل|ل)?(?:عميل|ليد)$|^(?:him|her|them)$/i;

/** Two different client codes in one sentence. */
export const manyClients = (text: string) => new Set((text.match(/\bL-\d{1,8}\b/gi) ?? []).map((c) => c.toUpperCase())).size > 1;

function leadTarget(value: string): Pick<LeadCommand, 'ref' | 'target'> | null {
  const whole = value.trim();
  const target = whole.replace(CLIENT_PREFIX, '').replace(/^لـ\s*/, '');
  if (/^L-\d{1,8}$/i.test(target)) return { ref: target.toUpperCase() };
  return target && !GENERIC.test(target) && !GENERIC.test(whole) && target.split(/\s+/).length <= 5 ? { target } : null;
}

/** Note and lost-reason clauses; null when any part of the tail is not understood. */
function readSuffix(tail: string): { note?: string; lostReason?: string } | null {
  const out: { note?: string; lostReason?: string } = {};
  let rest = tail;
  while (rest.trim()) {
    const head = CLAUSE.exec(rest);
    if (!head) return null;
    const key = head[1] ? 'note' : 'lostReason';
    const after = rest.slice(head[0].length);
    const end = CLAUSE_END.exec(after);
    const value = (end ? after.slice(0, end.index) : after).trim();
    if (!value || out[key]) return null;
    out[key] = value;
    rest = end ? after.slice(end.index) : '';
  }
  return out;
}

/** The command only when the whole sentence is understood; anything else is null (never a guess). */
export function readLeadCommand(text: string): LeadCommand | null {
  const clean = text.trim();
  if (manyClients(clean)) return null;

  const noteOnly = /^(note(?:\s+to)?|add (?:a )?note to|(?:(?:ضيف|اكتب|سجل)\s+)?ملاحظ[ةه](\s+(?:لـ\s*|(?:ل|على|عند)\s+))?)(?:(?<=لـ\s*)|\s+|(?<=\s))(.+?)(?:\s*:\s*|\s+(?:that|إن|ان)\s+)(.+)$/is.exec(clean);
  if (noteOnly) {
    let who = noteOnly[3].trim();
    // An attached "ل" may belong to the name: search without it (a substring of both), and the broker picks.
    if (/[ء-ي]/.test(noteOnly[1]) && !noteOnly[2] && /^ل(?!ل?(?:عميل|ليد))(?:ـ|[ء-ي]{2}|L-)/i.test(who)) who = who.replace(/^لـ?/, '');
    const target = leadTarget(who);
    return target ? { ...target, note: noteOnly[4].trim() } : null;
  }

  const cut = SUFFIX_START.exec(clean);
  const suffix = readSuffix(cut ? clean.slice(cut.index) : '');
  if (!suffix) return null;
  const words = (cut ? clean.slice(0, cut.index) : clean).replace(/[.!؟]+$/, '').trim().split(/\s+/);

  let stage: LeadStage | undefined;
  let linked = false;
  for (let k = 3; k >= 1 && !stage; k--) {
    if (words.length <= k) continue;
    const said = normalizeSearchWords(words.slice(-k).join(' '));
    const attached = said.replace(/^(?:لل|ل)/, '');
    const found = stages[said] ?? stages[said.replace(/^ال/, '')];
    if (found) stage = found;
    else if (stages[attached]) { stage = stages[attached]; linked = true; }
    if (stage) words.splice(-k);
  }
  if (!stage) return null;
  let isForm = false;
  while (words.length) {
    const last = normalizeSearchWords(words[words.length - 1]);
    if (/^(?:to|as|stage|الي|لـ|ل|ل?مرحله|للمرحله)$/.test(last)) linked = true;
    else if (/^(?:is|بقي|بقت)$/.test(last)) isForm = true;
    else break;
    words.pop();
  }
  // normalizeSearchWords drops the shadda, so غيّر and خلّي read as غير and خلي.
  const verb = /^(?:move|change|set|mark|انقل|غير|خلي)$/.exec(normalizeSearchWords(words[0] ?? ''))?.[0];
  if (verb) words.shift();
  while (words.length && /^(?:حاله|مرحله|status|stage|of)$/.test(normalizeSearchWords(words[0]))) words.shift();
  while (words.length && /^(?:status|stage)$/i.test(words[words.length - 1])) words.pop();
  const named = words.join(' ');
  const target = leadTarget(named);
  if (!target) return null;
  // "X is S" and "خلي X S" also look like searches: the client must be named clearly (a code, or "client X").
  const clear = Boolean(target.ref) || CLIENT_PREFIX.test(named);
  if (verb === 'خلي' || (!verb && isForm)) { if (!clear) return null; }
  else if (!verb || (!linked && verb !== 'mark')) return null;
  if (suffix.lostReason && stage !== 'lost') return null;
  return { ...target, stage, ...suffix };
}

// Words that only make sense about a client.
const STRONG_EN = /\bl-\d+\b|\b(?:called|spoke (?:to|with)|talked (?:to|with)|texted|i met|met with|no answer|didn'?t answer|call (?:him|her|them)|remind me|follow[ -]?up (?:with|on|him|her|tomorrow|next)|add (?:a )?note|negotiating|wants to (?:view|see))\b|\b(?:move|set|mark|change) .+ (?:to|as) (?:new|contacted|interested|viewing|negotiation|reservation|won|lost|junk)\b/;
const STRONG_AR = /(?:^|\s)و?(?:كلمت|كلمته|كلمتها|اتكلمت|كلمني|كلمتني|اتصلت|رنيت|قابلت|فكرني)(?:\s|$)|مردش|مبيردش|هيعاين|يعاين|ملاحظه|(?:^|\s)(?:انقل|خلي) .*(?:معاينه|مهتم|تفاوض|حجز|ضاعت|اتقفلت)/;
const WEAK_EN = /\b(?:lead|client|customer|interested|viewing (?:today|tomorrow|on)|negotiation|reserved|follow[ -]?up|(?:is|was) (?:lost|won)|deal (?:lost|won|closed))\b/;
const WEAK_AR = /(?:^|\s)و?(?:ال|لل|ل)?(?:عميل|ليد)(?:\s|$)|(?:^|\s)(?:مهتم|تفاوض|للتفاوض|اتقفلت|ضاعت|حجز|متابعه)(?:\s|$)|معاينه (?:بكره|النهارده|يوم)/;
const NOT_A_COMMAND = /^(?:show|list|who|what|how|which|why|where|when|find|search|open|get|are there|do i|مين|كام|ايه|ازاي|ليه|امتي|فين|هات|اعرض|وريني|دور|ابحث|افتح)(?:\s|$)|^(?:add (?:a )?(?:new )?(?:lead|client)|(?:ضيف|سجل) (?:عميل|ليد))(?:\s|$)|[?؟]$|how many|(?:^|\s)كام(?:\s|$)|by stage|lead (?:pipeline|sources?)|^l-\d+$/;

/** A wide, free check: could this be about a client? Then the server's reader decides. */
export function mayBeClientCommand(text: string, reportPhrase = false): boolean {
  const q = normalizeSearchWords(text);
  if (!q || NOT_A_COMMAND.test(q)) return false;
  if (STRONG_EN.test(q) || STRONG_AR.test(q)) return true;
  return !reportPhrase && (WEAK_EN.test(q) || WEAK_AR.test(q));
}

/** Examples shown to brokers. Each one is read by the free reader above (see the tests). */
export const commandExamples = (lang: Lang, name?: string): string[] => {
  const arName = name?.trim() || 'منى';
  const enName = name?.trim() || 'Mona';
  return lang === 'ar'
    ? [`انقل ${arName} إلى معاينة`, `خلي العميل ${name?.trim() || 'أحمد'} مهتم`, `انقل ${arName} للتفاوض وضيف ملاحظة: عايز خصم`, `ضيف ملاحظة لـ ${arName}: كلمها الأحد`]
    : [`Move ${enName} to showing`, `Set ${enName} as negotiation and add note: wants a discount`, `Mark ${enName} lost because of price`, `Add note to ${enName}: call her Sunday`];
};

/** A random id for one save, so a retry after a lost answer never saves twice. Uses the platform's random UUID when it has one. */
export const newRequestId = () => (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const n = Math.floor(Math.random() * 16);
  return (c === 'x' ? n : (n % 4) + 8).toString(16);
});
