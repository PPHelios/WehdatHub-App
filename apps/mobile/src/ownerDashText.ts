import type { Lang } from '@wehdathub/shared';

// Words of the platform owner's pages (Today, Agencies, Money, Problems, Growth, Quality, Settings). Egyptian Arabic first.
// `{n}` style slots are filled by odt(). An id the server adds later has no word here: labelOf() shows the id itself.
const ar = {
  today: 'النهارده', agencies: 'الشركات', money: 'الفلوس', problems: 'المشاكل', more: 'المزيد', growth: 'النمو', quality: 'الجودة', settings: 'إعدادات المالك', announce: 'إعلان للمديرين', newAgency: 'شركة جديدة', agency: 'الشركة',
  workAsBroker: 'اشتغل كبروكر', workAsBrokerHint: 'ارجع لصفحات البروكر. تقدر ترجع لوضع المالك من «المزيد».', ownerMode: 'وضع المالك', ownerModeHint: 'متابعة الشركات والفلوس والمشاكل', accountSettings: 'حسابي وإعدادات التطبيق', accountHint: 'اللغة، المظهر، القفل، الخروج',
  growthHint: 'التسجيل، الاستمرار، المصادر، اللي سابونا', qualityHint: 'السرعة، الإشعارات، البحث، النسخ', settingsHint: 'فتح التسجيل، طرق الدفع، الأهداف، التنبيهات', announceHint: 'رسالة لكل مديري الشركات', newAgencyHint: 'اعمل شركة وابعت لينك المالك',
  ownerOnly: 'الصفحة دي لصاحب التطبيق بس.', updated: 'آخر تحديث {t}', stale: 'مقدرناش نحدّث. دي آخر أرقام وصلت.', none: 'مفيش', noData: 'لسه مفيش بيانات كفاية', open: 'افتح', egp: 'جنيه',

  kpi_monthly_revenue: 'الدخل الشهري (تقديري)', kpi_paying: 'شركات بتدفع', kpi_trial_paid: 'تجارب دفعت', kpi_active_agencies: 'شركات نشطة الأسبوع ده', kpi_active_people: 'ناس نشطة الأسبوع ده', kpi_at_risk: 'شركات في خطر', kpi_people_errors: 'ناس قابلها عطل (7 أيام)', kpi_uptime: 'الخدمة شغالة (30 يوم)',
  x_collected: 'اتحصّل {n}', x_paying: '{a} جديدة · {b} مشيت', x_people: '{a} النهارده · {b} الشهر ده', x_active: 'من {n} نشطين', x_down: '{n} دقيقة واقفة', of: '{a} من {b}',
  target: 'الهدف {n}', noTarget: 'من غير هدف', vsMonth: 'عن الشهر اللي فات', vsWeek: 'عن الأسبوع اللي فات', vsBefore: 'عن الفترة اللي فاتت', same: 'زي ما هو', points: '{n} نقطة', up: 'زاد {n}', down: 'قل {n}',
  tone_good: 'كويس', tone_warn: 'قرّب من الهدف', tone_bad: 'محتاج تدخّل', tone_neutral: 'من غير تقييم',
  needsYou: 'محتاجينك', needsNone: 'مفيش حاجة مستنياك دلوقتي.', trend: 'آخر 12 شهر', trendCollected: 'المتحصّل', trendMonthly: 'القيمة الشهرية', trendSpoken: '{s}: من {a} في {b} لـ {c} في {d}',
  inbox: 'الوارد', need_maintenance: 'وضع الصيانة لسه شغال', need_quota: 'شركات رصيدها قرب يخلص', need_backup: 'النسخة الاحتياطية متأخرة أو مش مقروءة', oldestWait: 'أقدم واحد مستني من {d}', f_low_credits: 'رصيدها قرب يخلص', need_payments: 'مدفوعات مستنية التأكيد', need_creditRequests: 'طلبات رصيد', need_endingSoon: 'تجارب قربت تخلص', need_lapsed: 'اشتراكات خلصت', need_aiHigh: 'تكلفة الذكاء الاصطناعي عالية', need_signups: 'تسجيلات جديدة', need_dormant: 'شركات هديت', need_newErrors: 'أعطال جديدة', need_failedJobs: 'مهام متأخرة', need_stuck: 'إشعارات واقفة', need_fbDown: 'صفحات فيسبوك مفصولة', need_places: 'أماكن محتاجة مراجعة', need_searches: 'عمليات بحث محتاجة مراجعة', need_reports: 'بلاغات من الناس', need_demos: 'طلبات عرض', onWebsite: 'على الموقع',

  searchAgency: 'ابحث باسم الشركة', noAgencies: 'مفيش شركات هنا.', clearFilters: 'اعرض كل الشركات',
  f_all: 'الكل', f_risk: 'في خطر', f_paying: 'بتدفع', f_trial: 'تجربة', f_quiet: 'هادية', f_new: 'جديدة', f_lost: 'مشيت', f_active: 'نشطة', f_people_errors: 'قابلها أعطال', f_suspended: 'موقوفة', f_test: 'تجريبية',
  health_risk: 'في خطر', health_watch: 'تابعها', health_new: 'جديدة', health_good: 'كويسة', test: 'تجريبية', suspended: 'موقوفة',
  src_paid: 'مدفوعة', src_trial: 'تجربة', src_pilot: 'شريك (ببلاش)', src_free: 'مجانية', until: 'لحد {d}', people: '{a} نشط من {b}', leads30: '{n} في 30 يوم', lastSeen: 'آخر ظهور {d}', neverSeen: 'محدش دخل لسه', neverActive: 'ما دخلش لسه', perMonth: '{n} في الشهر',
  r_quiet: 'محدش استخدم التطبيق بقاله {d}', r_trial_ending: 'التجربة تخلص {d} ومفيش دفعة', r_plan_ending: 'الاشتراك يخلص {d} ومفيش تجديد', r_lapsed: 'الاشتراك خلص {d}', r_usage_drop: 'الاستخدام نزل من {a} لـ {b} في أسبوع', r_errors: 'قابلهم {n} في 7 أيام', r_never: 'محدش استخدم التطبيق لسه', r_trial_lapsed: 'التجربة خلصت {d}', inDays: 'بعد {d}', agoDays: 'من {d}', todayWord: 'النهارده', x_watch: '{n} محتاجين متابعة',
  whyRisk: 'ليه محتاجة متابعة', whatsappOwner: 'واتساب المالك', planMoney: 'الباقة والفلوس', plan: 'الباقة', monthlyValue: 'القيمة الشهرية', paid30: 'دفعت في 30 يوم', paidAll: 'دفعت من الأول', ai30: 'تكلفة الذكاء الاصطناعي (30 يوم)', payments: 'آخر المدفوعات', pending: 'مدفوعات مستنية التأكيد', noPending: 'مفيش مدفوعات مستنية.',
  usage: 'الاستخدام', usageHint: 'الأسبوع ده، وبين قوسين اللي قبله', days14: 'آخر 14 يوم', act_add_unit: 'وحدات اتضافت', act_search: 'عمليات بحث', act_open_unit: 'وحدات اتفتحت', act_share_unit: 'وحدات اتبعتت', act_add_lead: 'ليدز اتضافت', act_log_call: 'مكالمات اتسجلت', act_book_showing: 'معاينات اتحجزت', act_showing_result: 'نتايج معاينات', act_send_shortlist: 'ترشيحات اتبعتت', act_record_deal: 'صفقات اتسجلت', act_save_review: 'مراجعات اتحفظت',
  errorsHit: 'أعطال قابلتهم', noErrors: 'مفيش أعطال مفتوحة.', team: 'الناس', noPeople: 'مفيش حد لسه.', role_owner: 'مالك', role_manager: 'مدير', role_team_lead: 'تيم ليد', role_broker: 'بروكر', role_data_entry: 'مدخل بيانات',
  control: 'التحكم', testSwitch: 'شركة تجريبية', testHint: 'مش بتتحسب في أي رقم.', source: 'عرفونا منين', changePlan: 'غيّر الباقة', suspend: 'أوقف الشركة', resume: 'رجّع الشركة',
  suspendAsk: 'توقف «{a}»؟', suspendBody: 'كل ناسها هيخرجوا من التطبيق ومش هيقدروا يدخلوا لحد ما ترجّعها.', suspendDone: 'الشركة اتوقفت.', resumeAsk: 'ترجّع «{a}»؟', resumeBody: 'ناسها هيقدروا يدخلوا تاني.', resumeDone: 'الشركة رجعت.',
  planPick: 'اختار الباقة', planFor: 'المدة', keepUntil: 'لحد نفس اليوم ({d})', months1: 'شهر من النهارده', monthsN: '{n} شهور من النهارده', months12: 'سنة من النهارده', pilot: 'شريك (ببلاش)', review: 'راجع التغيير', planAsk: 'تغيّر باقة «{a}»؟', planBody: 'هتبقى {p}، {d}.', planDone: 'الباقة اتغيرت.', noUntil: 'من غير تاريخ',
  confirmPay: 'أكّد الدفع', cancelPay: 'الغي الطلب', confirmPayAsk: 'تأكد {n} من «{a}»؟', confirmPayBody: 'الاشتراك أو الرصيد هيتفعّل على طول. اتأكد إن الفلوس وصلت.', confirmPayDone: 'الدفع اتأكد.', cancelPayAsk: 'تلغي طلب {n} من «{a}»؟', cancelPayBody: 'مش هيتفعّل حاجة، وهيقدروا يبعتوا طلب جديد.', cancelPayDone: 'الطلب اتلغى.', reference: 'رقم العملية {r}', reported: 'العميل بلّغ إنه حوّل', nextPlan: '{p} هتبدأ يوم {d}', shortBy: 'المبلغ أقل من المطلوب ({n}). هتقبله وتفعّل؟', received: 'المبلغ اللي وصل (جنيه)', rejectPay: 'ارفض', rejectReason: 'سبب الرفض', rejectPayDone: 'الطلب اترفض.', askBad: 'اكتب رقم صحيح.', askReason: 'اكتب السبب.',
  approvals: 'مستنية موافقتك', approve: 'وافق', reject: 'ارفض', approveDone: 'اتوافق.', rejectDone: 'اترفض.', askApprove: 'توافق على «{a}»؟', askReject: 'ترفض «{a}»؟', approvalSignup: 'تسجيل جديد · {p}', approvalCredits: 'طلب رصيد {n}', approvalReferral: 'مكافأة دعوة: {a} دعا {b}', sendStart: 'ابعت لينك البداية', giveCredits: 'إضافة رصيد', creditsField: 'عدد الرصيد', creditsDone: 'الرصيد اتضاف.', addSeats: 'إضافة مستخدمين', seatsField: 'عدد المستخدمين الإضافيين', seatsDone: 'اتضافوا. المبلغ {n}.',
  identityFailed: 'التأكيد ما تمش، ومفيش حاجة اتغيرت.', identityHint: 'هنطلب البصمة أو الوش أو رمز التليفون.', saved: 'اتحفظ.',
  kind_plan: 'اشتراك', kind_credits: 'رصيد', kind_credit_bundle: 'رصيد', kind_upgrade: 'ترقية', kind_extra_seats: 'مقاعد إضافية', st_pending: 'مستني', st_confirmed: 'مؤكد', st_cancelled: 'ملغي', st_rejected: 'مرفوض',

  profit: 'الباقي بعد التكلفة', aiCost: 'تكلفة الذكاء الاصطناعي', fixedCost: 'تكاليف ثابتة', estimate: 'تقديري', movement: 'حركة القيمة الشهرية', mv_start: 'أول الشهر', mv_new: 'جديد', mv_upgraded: 'ترقية', mv_downgraded: 'نزول باقة', mv_lost: 'مشيوا', mv_end: 'دلوقتي', byPlan: 'حسب الباقة', costs: 'تكلفة كل شركة (30 يوم)', costLine: 'تكلفة {a} · دفعت {b}',

  errors: 'أعطال', reports: 'بلاغات', slowPages: 'صفحات بطيئة', openTab: 'مفتوحة', closedTab: 'مقفولة', noProblems: 'مفيش مشاكل مفتوحة. كله تمام.', noClosed: 'مفيش حاجة مقفولة لسه.', refresh: 'حدّث', fixed: 'اتصلحت', ignore: 'تجاهل', reopen: 'افتحها تاني', close: 'اقفل البلاغ', details: 'التفاصيل', fixedDone: 'اتقفلت. لو رجعت هتوصلك.', ignoredDone: 'اتجاهلت، ومش هتوصلك تاني.', reopenedDone: 'اتفتحت تاني.',
  state_open: 'مفتوحة', state_fixed: 'اتصلحت', state_ignored: 'متجاهلة', cameBack: 'رجعت تاني', since: 'من {d}', last: 'آخر مرة {d}', versions: 'النسخ', whereAt: 'المكان', technical: 'تفاصيل تقنية', byReporter: '{a} من {b}',

  funnel: 'من التسجيل للدفع (90 يوم)', fn_started: 'بدأوا التسجيل', fn_verified: 'أكدوا الرقم', fn_activated: 'ضافوا أول شغل', fn_week: 'رجعوا بعد أسبوع', fn_paid: 'دفعوا', staying: 'كام شركة لسه معانا', stayingHint: 'من اللي سجّلوا في كل شهر', stayingSize: '{m} ({n})', afterMonths: 'بعد {n}', month1: 'شهر', month2: 'شهرين', month3: '3 شهور', sources: 'بيعرفونا منين (90 يوم)', sourceLine: '{a} سجّلوا · {b} دفعوا', lost: 'اللي مشيوا (6 شهور)', lostLine: '{m} · {e} في الشهر', noLost: 'محدش مشي. كويس.',
  so_facebook: 'فيسبوك', so_instagram: 'انستجرام', so_google: 'جوجل', so_friend: 'صاحب', so_referral: 'كود دعوة', so_team: 'فريقنا كلّمه', so_other: 'حاجة تانية', so_unknown: 'مش معروف',

  peopleTrend: 'ناس نشطة كل أسبوع', slow: 'أبطأ الصفحات', slowLine: 'العادي {a} ث · الأبطأ {b} ث · {n}', delivery: 'الإشعارات (7 أيام)', sent: 'وصلت', failed: 'فشلت', stuck: 'واقفة', searches: 'البحث', searchTotal: 'كل البحث', searchZero: 'من غير نتايج', appVersions: 'نسخ التطبيق (7 أيام)', features: 'استخدام المميزات', featureLine: '{a} · {b}', openReports: 'بلاغات مفتوحة', oldest: 'الأقدم {d}', crashes: 'افتح تقرير توقف التطبيق',

  signupAndPay: 'التسجيل والدفع', targets: 'الأهداف', targetsHint: 'لون كل رقم في «النهارده» بيتحدد من هدفه. سيبه فاضي لو مش عايز هدف.', targetMax: '{l} (الأقصى)', targetBad: 'اكتب رقم صحيح في: {l}', saveTargets: 'احفظ الأهداف',
  waTitle: 'الدخول بواتساب', waSwitch: 'الدخول والتسجيل بواتساب', waOverCap: 'السماح برسائل بعد {cap} رسالة/شهر (مدفوعة)',
  waUsed: 'استخدمت {used} من {free} رسالة الشهر ده',
  waBreakdown: 'أكواد دخول: {login} · أكواد تسجيل: {signup} · رسائل ترحيب: {welcome} · تانية: {other}',
  waResetOver: 'التجاوز مفعّل: الرسائل هتكمّل بعد الحد الشهري (ممكن تتحاسب من ميتا). العداد بيرجع صفر يوم {date}',
  waResetCap: 'الأكواد بتقف عند {authCap}، وكل الرسائل عند {totalCap}. العداد بيرجع صفر يوم {date}',
  waStopped: 'متوقف: وصلنا للحد، الدخول والتسجيل بواتساب مقفولين لحد أول الشهر.',
  waPastFree: 'عدّينا الحد المجاني — الرسائل شغالة لأن التجاوز مفعّل.',
  waNearLimit: 'قربنا من الحد الشهري.',
  f_ending: 'تجربة بتخلص', f_lapsed: 'خلصت',
  undoPay: 'الغي آخر دفعة (غلط)', undoAsk: 'تلغي آخر دفعة؟ الباقة والمدة هيرجعوا زي ما كانوا.', refundPay: 'اترد المبلغ', refundAsk: 'تسجّل إن {n} اترد؟ الباقة مش هتتغير.', done: 'تم.',
  trialMore: 'مدّد التجربة 7 أيام', graceMore: 'مدّد السماح 7 أيام', priceLock: 'تثبيت السعر 12 شهر', founding: 'شريك مؤسس', leaveWhy: 'مشيت ليه؟', msgManagers: 'ابعت رسالة للمديرين', msgTitle: 'الرسالة', msgAsk: 'تبعت «{t}» للمديرين؟',
  signOutAll: 'خرّجه', changePhone: 'غيّر الرقم', signOutAsk: 'تخرّج {a} من كل الأجهزة؟', phoneAsk: 'رقم {a} يبقى {n}؟',
  why_price: 'السعر', why_missing_feature: 'ناقص حاجة', why_hard_to_use: 'صعب', why_not_using: 'مش بيستخدموه', why_other_tool: 'برنامج تاني', why_closed_business: 'قفلوا', why_other: 'سبب تاني',
  monthlyProfit: 'ربح الشهر التقديري', renewals: 'تجديدات جاية', expiredPays: 'طلبات دفع انتهت', reopenPay: 'افتحه تاني', refUsed: 'رقم التحويل مستخدم قبل كده', plansWeb: 'الأسعار والباقات', onWeb: 'على الموقع',
  service: 'الخدمة', maintenance: 'وقف للصيانة', maintenanceMsg: 'رسالة الصيانة', minVersion: 'أقدم نسخة تطبيق مسموحة', minVersionWarn: 'خلي بالك: النسخة دي أحدث من نسختك الحالية ({v}). لو حفظتها هتحتاج تحدّث التطبيق.', saveService: 'احفظ', serviceAsk: 'تحفظ إعدادات الخدمة؟', lastBackup: 'آخر نسخة احتياطية', backupNone: 'مش متظبط', backupError: 'مقدرناش نقرا مخزن النسخ', backupOld: '(قديمة)', replyField: 'رد لصاحب البلاغ (اختياري)',
  announceAsk: 'تبعت الإعلان لكل المديرين؟', announceBody: '«{t}» هيوصل على طول، ومينفعش يتسحب.', announceNeed: 'اكتب عنوان ونص.', announceDone: 'اتبعت لـ {n}.',
  heardAbout: 'عرفتنا منين؟ (اختياري)',

  shortenAsk: 'تقصّر مدة «{a}»؟', shortenBody: 'لسه ليها وقت لحد {d}، والتغيير ده ({p}، {t}) هيضيّع جزء منه.', shorten: 'قصّر المدة',
  extend: 'مدّد الاشتراك', extendHint: 'الشهور بتتضاف على النهاية الحالية، أو من النهارده لو الباقة خلصت.', extendMonths: 'عدد الشهور (1 لـ 36)', extendPaid: 'فلوس وصلت', extendGift: 'هدية', extendAmount: 'المبلغ اللي وصل (جنيه)', extendMonthsBad: 'اكتب عدد شهور من 1 لـ 36.', extendAmountBad: 'اكتب المبلغ اللي وصل، من غير كسور.', extendReview: 'راجع التمديد', extendAsk: 'تمدّد اشتراك «{a}»؟', extendPaidBody: 'هيتضاف {m}، ويتسجّل {n} كدفعة مؤكدة.', extendGiftBody: 'هيتضاف {m} هدية، ومش بيتحسب في الدخل.', extendDone: 'الاشتراك اتمدّد لحد {d}.',
  startPlan: 'الباقة', np_pilot: 'تجريبي مجاني (مكتب، من غير نهاية)', np_pilot14: 'تجريبي موجّه 14 يوم (مكتب)', np_trial: 'تجربة 14 يوم',
  need_deletions: 'طلبات حذف حساب', deletions: 'طلبات حذف الحساب', deletionsHint: 'امسح البيانات وابعت للشخص تأكيد قبل آخر ميعاد، وبعدين دوس «اتمسح».', deletionsNone: 'مفيش طلبات.', scope_agency: 'الشركة كلها', scope_account: 'حساب شخص واحد', scope_solo: 'حساب شخص واحد', deletionDue: 'آخر ميعاد {d}', deletionWaiting: 'مستني كود التأكيد: ماتمسحش حاجة', deletionDone: 'اتمسح', deletionClose: 'اقفل الطلب', deletionAsk: 'البيانات اتمسحت فعلاً؟', deletionCloseAsk: 'تقفل الطلب ده من غير مسح؟', deletionBody: 'طلب {w} هيخرج من القايمة.', deletionSaved: 'الطلب اتقفل.',
};

const en: Record<keyof typeof ar, string> = {
  today: 'Today', agencies: 'Agencies', money: 'Money', problems: 'Problems', more: 'More', growth: 'Growth', quality: 'Quality', settings: 'Owner settings', announce: 'Announcement', newAgency: 'New agency', agency: 'Agency',
  workAsBroker: 'Work as broker', workAsBrokerHint: 'Go to the broker pages. "Owner mode" under More brings you back.', ownerMode: 'Owner mode', ownerModeHint: 'Agencies, money and problems', accountSettings: 'My account and app settings', accountHint: 'Language, look, lock, sign out',
  growthHint: 'Sign-ups, staying, sources, who left', qualityHint: 'Speed, notifications, search, versions', settingsHint: 'Sign-up, payment channels, targets, alerts', announceHint: 'A message to every agency manager', newAgencyHint: 'Create one and send its owner the link',
  ownerOnly: 'This page is only for the owner of the app.', updated: 'Updated {t}', stale: 'Could not refresh. These are the last numbers we got.', none: 'None', noData: 'Not enough data yet', open: 'Open', egp: 'EGP',

  kpi_monthly_revenue: 'Monthly revenue (estimate)', kpi_paying: 'Paying agencies', kpi_trial_paid: 'Trials that paid', kpi_active_agencies: 'Active agencies this week', kpi_active_people: 'Active people this week', kpi_at_risk: 'Agencies at risk', kpi_people_errors: 'People who hit an error (7 days)', kpi_uptime: 'Service working (30 days)',
  x_collected: 'Collected {n}', x_paying: '{a} new · {b} lost', x_people: '{a} today · {b} this month', x_active: 'of {n} active', x_down: '{n} min down', of: '{a} of {b}',
  target: 'Target {n}', noTarget: 'No target', vsMonth: 'from last month', vsWeek: 'from last week', vsBefore: 'from the period before', same: 'No change', points: '{n} pts', up: 'up {n}', down: 'down {n}',
  tone_good: 'Good', tone_warn: 'Close to target', tone_bad: 'Needs attention', tone_neutral: 'Not rated',
  needsYou: 'Needs you', needsNone: 'Nothing is waiting for you.', trend: 'Last 12 months', trendCollected: 'Collected', trendMonthly: 'Monthly value', trendSpoken: '{s}: from {a} in {b} to {c} in {d}',
  inbox: 'Inbox', need_maintenance: 'Maintenance is still on', need_quota: 'Agencies running out of credits', need_backup: 'Backup is old or unreadable', oldestWait: 'oldest waiting {d}', f_low_credits: 'Low credits', need_payments: 'Payments to confirm', need_creditRequests: 'Credit requests', need_endingSoon: 'Trials ending soon', need_lapsed: 'Plans that ended', need_aiHigh: 'High AI cost', need_signups: 'New sign-ups', need_dormant: 'Agencies gone quiet', need_newErrors: 'New errors', need_failedJobs: 'Late jobs', need_stuck: 'Stuck notifications', need_fbDown: 'Facebook pages disconnected', need_places: 'Places to review', need_searches: 'Searches to review', need_reports: 'User reports', need_demos: 'Demo requests', onWebsite: 'On the website',

  searchAgency: 'Search by agency name', noAgencies: 'No agencies here.', clearFilters: 'Show all agencies',
  f_all: 'All', f_risk: 'At risk', f_paying: 'Paying', f_trial: 'Trial', f_quiet: 'Quiet', f_new: 'New', f_lost: 'Lost', f_active: 'Active', f_people_errors: 'Hit errors', f_suspended: 'Suspended', f_test: 'Test',
  health_risk: 'At risk', health_watch: 'Watch', health_new: 'New', health_good: 'Good', test: 'Test', suspended: 'Suspended',
  src_paid: 'Paid', src_trial: 'Trial', src_pilot: 'Pilot (free)', src_free: 'Free', until: 'until {d}', people: '{a} of {b} active', leads30: '{n} in 30 days', lastSeen: 'Last seen {d}', neverSeen: 'Nobody has opened it yet', neverActive: 'Not opened yet', perMonth: '{n} a month',
  r_quiet: 'Nobody used the app for {d}', r_trial_ending: 'Trial ends {d}, no payment yet', r_plan_ending: 'Plan ends {d}, no renewal yet', r_lapsed: 'Plan ended {d}', r_usage_drop: 'Use fell from {a} to {b} in a week', r_errors: 'They hit {n} in 7 days', r_never: 'Nobody has used the app yet', r_trial_lapsed: 'Trial ended {d}', inDays: 'in {d}', agoDays: '{d} ago', todayWord: 'today', x_watch: '{n} more to watch',
  whyRisk: 'Why it needs attention', whatsappOwner: 'WhatsApp the owner', planMoney: 'Plan and money', plan: 'Plan', monthlyValue: 'Monthly value', paid30: 'Paid in 30 days', paidAll: 'Paid so far', ai30: 'AI cost (30 days)', payments: 'Last payments', pending: 'Payments to confirm', noPending: 'No payments are waiting.',
  usage: 'Use', usageHint: 'This week, with the week before in brackets', days14: 'Last 14 days', act_add_unit: 'Units added', act_search: 'Searches', act_open_unit: 'Units opened', act_share_unit: 'Units shared', act_add_lead: 'Leads added', act_log_call: 'Calls logged', act_book_showing: 'Showings booked', act_showing_result: 'Showing results', act_send_shortlist: 'Shortlists sent', act_record_deal: 'Deals recorded', act_save_review: 'Reviews saved',
  errorsHit: 'Errors they hit', noErrors: 'No open errors.', team: 'People', noPeople: 'Nobody yet.', role_owner: 'Owner', role_manager: 'Manager', role_team_lead: 'Team lead', role_broker: 'Broker', role_data_entry: 'Data entry',
  control: 'Control', testSwitch: 'Test agency', testHint: 'Not counted in any number.', source: 'Heard about us from', changePlan: 'Change plan', suspend: 'Suspend agency', resume: 'Resume agency',
  suspendAsk: 'Suspend "{a}"?', suspendBody: 'Everyone there is signed out and cannot get in until you resume it.', suspendDone: 'The agency is suspended.', resumeAsk: 'Resume "{a}"?', resumeBody: 'Its people can sign in again.', resumeDone: 'The agency is back.',
  planPick: 'Pick a plan', planFor: 'For how long', keepUntil: 'Same end day ({d})', months1: '1 month from today', monthsN: '{n} months from today', months12: '1 year from today', pilot: 'Pilot (free)', review: 'Review the change', planAsk: 'Change the plan of "{a}"?', planBody: 'It becomes {p}, {d}.', planDone: 'The plan is changed.', noUntil: 'no end date',
  confirmPay: 'Confirm', cancelPay: 'Cancel request', confirmPayAsk: 'Confirm {n} from "{a}"?', confirmPayBody: 'The plan or credits start right away. Check that the money arrived.', confirmPayDone: 'Payment confirmed.', cancelPayAsk: 'Cancel the {n} request from "{a}"?', cancelPayBody: 'Nothing starts, and they can send a new request.', cancelPayDone: 'Request cancelled.', reference: 'Reference {r}', reported: 'Transfer reported', nextPlan: '{p} starts on {d}', shortBy: 'This is less than asked ({n}). Accept it and activate?', received: 'Amount received (EGP)', rejectPay: 'Reject', rejectReason: 'Reason for rejecting', rejectPayDone: 'Request rejected.', askBad: 'Enter a whole number.', askReason: 'Enter the reason.',
  approvals: 'Waiting for your approval', approve: 'Approve', reject: 'Reject', approveDone: 'Approved.', rejectDone: 'Rejected.', askApprove: 'Approve "{a}"?', askReject: 'Reject "{a}"?', approvalSignup: 'New sign-up · {p}', approvalCredits: 'Asks for {n} credits', approvalReferral: 'Referral reward: {a} invited {b}', sendStart: 'Send the start link', giveCredits: 'Add credits', creditsField: 'Number of credits', creditsDone: 'Credits added.', addSeats: 'Add seats', seatsField: 'Extra seats', seatsDone: 'Added. Amount {n}.',
  identityFailed: 'Not confirmed. Nothing was changed.', identityHint: 'Your phone will ask for your fingerprint, face or passcode.', saved: 'Saved.',
  kind_plan: 'Plan', kind_credits: 'Credits', kind_credit_bundle: 'Credits', kind_upgrade: 'Upgrade', kind_extra_seats: 'Extra seats', st_pending: 'Waiting', st_confirmed: 'Confirmed', st_cancelled: 'Cancelled', st_rejected: 'Rejected',

  profit: 'Left after costs', aiCost: 'AI cost', fixedCost: 'Fixed costs', estimate: 'Estimate', movement: 'Monthly value, this month', mv_start: 'Start of month', mv_new: 'New', mv_upgraded: 'Upgraded', mv_downgraded: 'Downgraded', mv_lost: 'Lost', mv_end: 'Now', byPlan: 'By plan', costs: 'Cost per agency (30 days)', costLine: 'Cost {a} · paid {b}',

  errors: 'Errors', reports: 'Reports', slowPages: 'Slow pages', openTab: 'Open', closedTab: 'Closed', noProblems: 'No open problems. All good.', noClosed: 'Nothing closed yet.', refresh: 'Refresh', fixed: 'Fixed', ignore: 'Ignore', reopen: 'Reopen', close: 'Close report', details: 'Details', fixedDone: 'Closed. You hear about it if it comes back.', ignoredDone: 'Ignored. You will not hear about it again.', reopenedDone: 'Open again.',
  state_open: 'Open', state_fixed: 'Fixed', state_ignored: 'Ignored', cameBack: 'Came back', since: 'Since {d}', last: 'Last {d}', versions: 'Versions', whereAt: 'Where', technical: 'Technical details', byReporter: '{a} from {b}',

  funnel: 'From sign-up to payment (90 days)', fn_started: 'Started sign-up', fn_verified: 'Verified the number', fn_activated: 'Added their first work', fn_week: 'Back after a week', fn_paid: 'Paid', staying: 'How many agencies stay', stayingHint: 'Of those who signed up in each month', stayingSize: '{m} ({n})', afterMonths: 'After {n}', month1: '1 month', month2: '2 months', month3: '3 months', sources: 'Where they come from (90 days)', sourceLine: '{a} signed up · {b} paid', lost: 'Who left (6 months)', lostLine: '{m} · {e} a month', noLost: 'Nobody left. Good.',
  so_facebook: 'Facebook', so_instagram: 'Instagram', so_google: 'Google', so_friend: 'A friend', so_referral: 'Referral code', so_team: 'Our team called', so_other: 'Other', so_unknown: 'Not known',

  peopleTrend: 'Active people each week', slow: 'Slowest screens', slowLine: 'Usual {a} s · slow {b} s · {n}', delivery: 'Notifications (7 days)', sent: 'Sent', failed: 'Failed', stuck: 'Stuck', searches: 'Search', searchTotal: 'All searches', searchZero: 'No results', appVersions: 'App versions (7 days)', features: 'Use of features', featureLine: '{a} · {b}', openReports: 'Open reports', oldest: 'Oldest {d}', crashes: 'Open the crash report',

  signupAndPay: 'Sign-up and payment', targets: 'Targets', targetsHint: 'The colour of each number on Today comes from its target. Leave one empty for no target.', targetMax: '{l} (at most)', targetBad: 'Type a valid number in: {l}', saveTargets: 'Save targets',
  waTitle: 'WhatsApp sign-in', waSwitch: 'WhatsApp sign-in and sign-up', waOverCap: 'Allow messages past {cap}/month (paid)',
  waUsed: '{used} of {free} messages used this month',
  waBreakdown: 'Sign-in codes: {login} · Sign-up codes: {signup} · Welcome messages: {welcome} · Other: {other}',
  waResetOver: 'Over-cap override is on: messages continue past the monthly cap (Meta may bill above the free tier). The count resets on {date}',
  waResetCap: 'Codes stop at {authCap}, all messages at {totalCap}. The count resets on {date}',
  waStopped: 'Stopped: the limit is reached. WhatsApp sign-in and sign-up are off until the month resets.',
  waPastFree: 'Past the free limit — messages continue because the override is on.',
  waNearLimit: 'Close to the monthly limit.',
  f_ending: 'Trial ending', f_lapsed: 'Lapsed',
  undoPay: 'Undo last payment (mistake)', undoAsk: 'Undo the last payment? The plan and dates go back to what they were.', refundPay: 'Refunded', refundAsk: 'Record that {n} was given back? The plan stays as it is.', done: 'Done.',
  trialMore: 'Extend trial 7 days', graceMore: 'Extend grace 7 days', priceLock: 'Price lock, 12 months', founding: 'Founding Partner', leaveWhy: 'Why did they leave?', msgManagers: 'Message the managers', msgTitle: 'Message', msgAsk: 'Send "{t}" to the managers?',
  signOutAll: 'Sign out', changePhone: 'Change number', signOutAsk: 'Sign {a} out everywhere?', phoneAsk: 'Change the number of {a} to {n}?',
  why_price: 'Price', why_missing_feature: 'Missing feature', why_hard_to_use: 'Hard to use', why_not_using: 'Not using it', why_other_tool: 'Another tool', why_closed_business: 'Business closed', why_other: 'Other',
  monthlyProfit: 'Estimated monthly profit', renewals: 'Renewals coming', expiredPays: 'Expired payment requests', reopenPay: 'Reopen', refUsed: 'Bank reference used before', plansWeb: 'Plans and prices', onWeb: 'On the website',
  service: 'Service', maintenance: 'Maintenance pause', maintenanceMsg: 'Maintenance message', minVersion: 'Oldest app version allowed', minVersionWarn: 'Heads up: this version is newer than your current app ({v}). Saving it may ask you to update.', saveService: 'Save', serviceAsk: 'Save the service settings?', lastBackup: 'Last database backup', backupNone: 'Not set up', backupError: 'Backup check failed', backupOld: '(old)', replyField: 'Reply to reporter (optional)',
  announceAsk: 'Send this to every manager?', announceBody: '"{t}" goes out right away and cannot be taken back.', announceNeed: 'Write a title and a text.', announceDone: 'Sent to {n}.',
  heardAbout: 'How did you hear about us? (optional)',

  shortenAsk: 'Shorten the time of "{a}"?', shortenBody: 'It still has time until {d}, and this change ({p}, {t}) cuts part of it.', shorten: 'Shorten it',
  extend: 'Extend subscription', extendHint: 'The months are added to the current end, or from today if the plan has ended.', extendMonths: 'Months (1 to 36)', extendPaid: 'Money received', extendGift: 'Gift', extendAmount: 'Amount received (EGP)', extendMonthsBad: 'Enter a number of months from 1 to 36.', extendAmountBad: 'Enter the amount received, in whole pounds.', extendReview: 'Review', extendAsk: 'Extend the subscription of "{a}"?', extendPaidBody: 'Adds {m} and records {n} as a confirmed payment.', extendGiftBody: 'Adds {m} as a gift, never counted as revenue.', extendDone: 'The subscription now runs until {d}.',
  startPlan: 'Plan', np_pilot: 'Free pilot (Office, no end date)', np_pilot14: 'Guided 14-day pilot (Office)', np_trial: '14-day trial',
  need_deletions: 'Account deletions', deletions: 'Account deletions', deletionsHint: 'Erase the data and confirm to the person before the due date, then press Erased.', deletionsNone: 'No requests.', scope_agency: 'The whole agency', scope_account: "One person's account", scope_solo: "One person's account", deletionDue: 'Due {d}', deletionWaiting: 'Waiting for its code: erase nothing', deletionDone: 'Erased', deletionClose: 'Close request', deletionAsk: 'Is the data really erased?', deletionCloseAsk: 'Close this request without erasing?', deletionBody: 'The request of {w} leaves the list.', deletionSaved: 'The request is closed.',
};

export type OwnerKey = keyof typeof ar;
export const ownerStrings = { ar, en };

/** A line of the owner pages, with its {slots} filled. */
export const odt = (lang: Lang, key: OwnerKey, slots?: Record<string, string | number>): string =>
  slots ? ownerStrings[lang][key].replace(/\{(\w+)\}/g, (whole, k: string) => (k in slots ? String(slots[k]) : whole)) : ownerStrings[lang][key];

/** The word for a server id ("need" + "payments"); an id from a newer server reads as itself, not as a blank. */
export const labelOf = (lang: Lang, group: string, id: string): string =>
  (ownerStrings[lang] as Record<string, string>)[`${group}_${id}`] ?? id.replace(/[_-]+/g, ' ');
