import type { AssistantMode } from '@wehdathub/shared';
import { normalizeSearchWords } from '../searchCapabilities';

function normalizeForRoute(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u0640\u064b-\u065f]/g, '')
    .replace(/\s+/g, ' ');
}

// Lead questions the server's search helper answers; the app must not read them as a command or a local shortcut.
const HELPER_QUESTION = new RegExp('^(?:' + [
  '(?:انا )?(?:ايه )?(?:اللي )?(?:ورايا|المطلوب مني|متاخر عندي|متاخر عليا)(?: ايه)?(?: النهارده)?', 'ايه (?:المطلوب مني|اللي ورايا|اللي متاخر عندي)(?: النهارده)?',
  'what do i have(?: today)?', 'who should i (?:have to )?call(?: today)?', '(?:overdue|late|missed) follow[ -]?ups?',
  'مين (?:مهتم|في التفاوض|حاجز|ضاع|(?:المفروض|لازم) (?:اكلمه|اتصل بيه)(?: النهارده)?)', 'كام (?:ليد|عميل) جديد(?: (?:النهارده|الشهر ده|الاسبوع ده))?',
  '(?:interested|contacted|reserved|won|lost) leads', 'leads in negotiation', 'leads? status',
  // Showings: next, late or without a result, mine, one person's (the text is folded: ة is ه, ى is ي).
  '(?:امتي )?(?:المعاينه الجايه|معاينتي الجايه|الزياره الجايه)(?: امتي)?', '(?:when is )?(?:my |the )?next (?:viewing|showing)',
  '(?:ال)?(?:معاينات|زيارات) (?:المتاخره|متاخره|اللي فاتت|اللي عدت|متسجلتش نتيجتها|من غير نتيجه)', '(?:past|overdue|missed) (?:viewings|showings)',
  '(?:معايناتي|زياراتي)(?: .+)?', '.{1,30} (?:عنده|عندها|وراه|وراها) (?:معاينه|معاينات|زياره)(?: .+)?', '(?:معاينات|زيارات) (?!ال).{1,30}'
].join('|') + ')$');

export function isHelperQuestion(clean: string): boolean {
  return HELPER_QUESTION.test(normalizeForRoute(clean).replace(/[؟?!.]+$/, '').trim());
}

// Writes the server previews itself (services/helperCommands.js RULES); these never open the app's own card.
const HELPER_COMMAND = new RegExp('^(?:' + [
  '(?:i )?(?:called|call|log (?:a )?call (?:to|for|with)) .+(?:no answer|answer|answered)',
  '(?:كلمت|اتصلت ب) ?.+ (?:بس )?(?:و ?)?(?:مردش|مردتش|ماردش|ما ردش|مرضيش(?: يرد)?|(?:مفيش|محدش)(?: حد)? رد(?: عليا)?|رد|ورد|اتكلمنا)',
  '(?:remind me to (?:call|follow up with)|schedule (?:a )?follow[ -]?up|move (?:the )?follow[ -]?up|mark (?:the )?follow[ -]?up) .+',
  '(?:schedule|book|set up|cancel) (?:a |the )?(?:viewing|showing) .+', '(?:خلي|خلّي|سجل|حط) معاين[ةه] .+', '(?:assign|reassign) .+ to .+', 'nudge .+',
  // "move <client> to <stage or broker>": the server decides which (services/helperCommands.js, services/leadCommand.js); the app keeps no stage list.
  'move .+ to .+',
  '(?:فكرني (?:اكلم|أكلم)|حط متابع[ةه]|خلي المتابع[ةه]|خلصت? متابع[ةه]|(?:حدد|احجز|حجز) معاين[ةه]|(?:الغي|الغى) (?:ال)?معاين[ةه]) .+',
  '(?:عين|حول) .+ ل.+', '(?:فكر|نبه) .+ تتابع .+',
  'add (?:a )?(?:new )?(?:lead|client)', '(?:ضيف (?:ليد|عميل)(?: جديد)?|ضيفلي (?:ليد|عميل))'
].join('|') + ')$', 'i');

export function isHelperCommand(clean: string): boolean {
  if (/^(?:delete|erase|merge|امسح|احذف|ادمج)(?:\s|$)/.test(normalizeForRoute(clean))) return true;
  // The shared fold (NFKC, digits, أ/ا, ة/ه, ى/ي, diacritics), so a spelling the patterns do not list still matches.
  const q = normalizeSearchWords(clean).replace(/[,،]/g, '').replace(/[.!؟?]+$/, '');
  return HELPER_COMMAND.test(q);
}

export function shouldUseAssistantEndpoint(clean: string, mode: AssistantMode, hasContext = false): boolean {
  if (mode !== 'auto') return true;
  const q = normalizeForRoute(clean);
  if (isHelperQuestion(clean)) return true;
  if (/\bleads by stage\b|\blead pipeline\b|(?:ال)?ليدز حسب المرحل[هة]|\bexpired leases\b|\bleases (?:have )?expired\b|\bdue cold calls\b|\bcold calls due\b|\bcold[- ]call (?:outputs?|leads|units)\b|\b(?:monthly target|target progress|sales closed|leases signed|money (?:received|paid)|deal commission share|booked commission|overdue (?:viewings|showings))\b|\bhow many (?:sales|leases) did\b/.test(q)) return true;
  if (hasContext && /^(?:closed deals by broker|الصفقات المقفوله لكل بروكر)$/.test(q)) return true;
  if (/\b(?:profit|earnings|revenue)\b|(?:كسبنا|ربحنا|ارباح|عملنا كام)|(?:عدد\s+)?الصفقات\s+المقفوله|(?:احسن|افضل|التوب)\s+سيلز|ايه اللي محتاج تدخلي|what needs my attention/.test(q) ||
      /(?:عنده\s+كام\s+ليد|(?:ضاف|سجل|دخل|خلص|عمل|كمل)\s+كام\s+(?:ليد|عميل|متابعه)|كام\s+متابعه\s+(?:خلص|عمل|كمل)|(?:كام|كم)\s+(?:ليد|عميل|متابعه).*(?:ضاف|سجل|دخل|خلص|عمل|كمل)|how many follow[ -]?ups did)/.test(q)) return true;
  if (hasContext && /^(?:(?:طب|طيب|and|what about)\s+)?(?:الشهر (?:ده|اللي فات)|الاسبوع (?:ده|اللي فات)|(?:this|last) (?:month|week)|(?:اخر|last)\s+[\d٠-٩]+\s+(?:ايام|يوم|days?))[؟?!.,]*$/.test(q)) return true;
  const comparison = /مقارنه|مقابل|^قارن\s|\b(?:compare|compared|versus|vs)\b/.test(q);
  const performance = /اداء|احصائيات|انتاجيه|عمل ايه|شغل|صفقات|بروكر|تيم|فريق|الشركه|المكتب|\b(?:performance|stats|deals?|brokers?|teams?|agency|how did)\b/.test(q);
  if ((comparison && performance) ||
      /^(?:(?:عندنا\s+)?(?:كام|كم|عدد)\s+(?:البروكر|بروكر|الوسطاء|وسطاء|تيم|الفرق|فريق)|how many (?:active )?(?:brokers|teams)|(?:broker|team) count)/.test(q) ||
      /مين\s+(?:احسن|افضل|عنده\s+(?:معاين|شوينج))|who\s+closed\s+the\s+most\s+deals|\btop\s+broker\b|(?:احسن|افضل)\s+بروكر/.test(q)) return true;
  if (
    hasContext &&
    /^(?:only\s+(?:by|for|closed\s+by)|just\s+(?:for|by)|بس\s+(?:بتوع|لـ|ل|قفلها)|increase\s+budget|raise\s+budget|bump\s+budget|under\s+[\d.,]+|(?:لو\s+)?(?:زودنا|ارفع|علي)\s+الميزاني|بحد\s+اقص[يى])\b/i.test(q)
  ) {
    return true;
  }
  return /(waiting\s*(?:over|>)\s*1|waiting\s+(?:for\s+)?(?:contact|to\s+be\s+called)|delayed\s+(?:first\s+contact|reply)|late\s+first\s+contact|no\s+first\s+contact|haven'?t\s+been\s+called|without\s+(?:a\s+)?(?:broker|agent|owner)|no\s+broker|not\s+assigned|unallocated|calls?\s+(?:due\s+)?today|approaching\s+sla|near\s+sla|sla\s+soon|about\s+to\s+breach|almost\s+overdue|opened.*(?:without|no)\s+follow|open(?:ed)?\s+(?:offer|link).*no\s+follow|viewed\s+(?:the\s+)?offer|no\s+next\s+step|missing\s+next\s+step|not\s+updating|silent\s+broker|quiet\s+broker|inactive\s+broker|who.*updat|scorecard|(?:how\s+is|performance\s+of|scorecard\s+for|status\s+of|summary\s+for|report\s+for)\s+\S+|what\s+(?:did|has)\s+.+\s+(?:do|done)|how\s+did\s+.+\s+do|\S+(?:'s|’s)\s+team\b|(?:the|my|our)\s+team\b|\bteam\s+(?:workload|activity|performance|calls|viewings|updates|deals|stats|summary)\b|(?:viewings?|showings?|calls?|updates?)\s+(?:by|for|of)\s+\S+|how\s+many\s+(?:viewings?|showings?|calls?|updates?|leads?|deals?|apartments?|villas?|units?|duplex(?:es)?|studios?|chalets?|penthouses?|offices?|shops?|townhouses?|twin\s*houses?)\s+(?:did|does|do)?|\b(?:viewings?|showings?)\s+(?:today|tomorrow|yesterday|this\s+week|last\s+week|next\s+week)\b|\b(?:today(?:'s|’s)?|tomorrow(?:'s|’s)?|yesterday(?:'s|’s)?)\s+(?:viewings?|showings?)\b|(?:upcoming|scheduled)\s+(?:viewings?|showings?)|who\s+has\s+(?:a\s+)?(?:showing|viewing)|(?:resale|primary)\s+deals?|deals?\s+(?:in|by|for|closed|involved|resale|primary)|(?:average|avg|median|first|reply)\s*response|response\s+time|how\s+fast.*(?:respond|reply)|speed\s+to\s+lead|fastest|slowest|stats\s+for\s+\S+|commission|payout|claimable|overdue|(?:missed|late|pending)\s+follow[ -]?ups?|unassigned|uncontacted|not\s+contacted|never\s+contacted|not\s+called|nobody\s+called|ad\s*spend|marketing\s*spend|\broi\b|\bcpl\b|\bcpd\b|facebook|\bfb\b|\bmeta\b|instagram|tiktok|google|olx|dubizzle|bayut|property\s*finder|nawy|lead\s+sources?|where\s+are\s+leads\s+coming\s+from|best\s+lead\s+source|leases?\s+ending|renewals?|win\s*\/?\s*loss|win\s*rate|conversion\s*rate|closing\s*rate|lost\s+reasons?|agency\s+brief|executive\s+brief|daily\s+brief|today'?s\s+summary|what\s+happened\s+today|how\s+are\s+we\s+doing|dashboard|overview|(?:من\s+غير|بدون)\s+(?:وسيط|بروكر|سيلز|حد)|مش\s+متوزع|لسه\s+متوزعوش|مش\s+متسلم|لسه\s+متسلموش|مفيش\s+حد\s+مسكهم|محدش\s+استلمهم|ملهمش\s+(?:وسيط|بروكر)|تاخر\s+اول\s+تواصل|تاخير\s+اول\s+تواصل|ات[اأ]خر(?:وا)?\s+في\s+اول\s+تواصل|محدش\s+كلم|لسه\s+متكلموش|محدش\s+اتصل|مكالمات\s+النهارده|متابعات\s+(?:متاخره|فايته|عدت)|مستنين.*(?:ساع|تواصل|رد)|انتظار.*ساع|بقالهم.*ساع|اكتر\s+من\s+ساع|عدي\s+ساعه|قربت.*ساع|قربوا\s+(?:يعدوا|يكسروا|يخلصوا|يتاخروا)|فتحوا.*(?:عرض|الرابط|اللينك).*(?:متابع|كلم)|شافوا\s+العرض|بدون\s+(?:خطوه|متابعه)\s*(?:جاي|تالي)|من\s+غير\s+خطوه|مبيحدث|مبيحدثش|مبيحدثوش|مش\s+بيحدث|مفيش\s+تحديث|بدون\s*تحديث|التزام.*(?:تحديث|فريق)|تحديثات\s+(?:الوسطاء|البروكرز)|(?:الوسطاء|البروكرز)?\s*اللي\s+مش\s+بيردوا|مش\s+بيردوا|مبيردوش|مش\s+بيتابعوا|مبيتابعوش|صامت|مين\s+(?:ساحب|نايم|مش\s+(?:شغال|بيرد|بيتابع))|(?:ايه\s+اخبار|اخبار|اداء|تقييم|شغل|ملخص|احصائيات|نتايج|ارقام)\s+\S+|\S+\s+(?:عمل|عملت|سجل|سجلت|كلم|كلمت|حدث|حدثت|قفل|قفلت|جاب|جابت)\s*(?:ايه|كام)?|(?:فريق|تيم)\s+\S+|\S+\s+(?:فريق|تيم)|(?:كام|كم)\s+(?:معاين|مكالم|تحديث|عميل|ليد|صفق|شقه|فيلا|وحده|دوبلكس|ستوديو|شاليه|بنتهاوس|مكتب|محل|تاون|توين)|معاينات\s+(?:النهارده|بكره|اليوم|امتي)|عندنا\s+(?:كام\s+)?معاين|جدول\s+المعاينات|صفقات\s+(?:ال)?(?:ريسيل|برايمر|في|قفلها|شارك)|وقت\s+الرد|متوسط\s+الرد|اول\s+رد|اسرع\s*(?:رد|واحد)|ابط[اأ]\s*(?:رد|واحد)|سرعه\s+الرد|بنرد\s+في\s+قد\s+ايه|فيسبوك|فيس\s*بوك|انستجرام|تيك\s*توك|جوجل|اوليكس|دوبيزل|بروبرتي|بيوت|نوي|عمولات|عموله|مستحقات\s+المطورين|صرف\s*تسويق|مصادر\s*(?:ال)?(?:عملاء|ليدز)|احسن\s+مصدر|افضل\s+مصدر|(?:العملاء|الليدز)\s+جايين\s+منين|عقود\s*(?:ال)?ايجار|ايجارات|تجديد\s+الايجار|خسار|ليه\s+بنخسر|الصفقات\s+اللي\s+ضاعت|معدل\s+القفل|نسبه\s+(?:القفل|النجاح)|(?:ملخص|لوحه|اداء|حاله|وضع|اخبار)\s+الشركه|تقرير\s+اليوم|الوضع\s+ايه)/i.test(q);
}
