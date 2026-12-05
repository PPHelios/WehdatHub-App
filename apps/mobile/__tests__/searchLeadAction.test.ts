import { commandExamples, manyClients, mayBeClientCommand, newRequestId, readLeadCommand } from '../src/leadCommand';

test.each([
  ['Move L-0002 to viewing; note: Saturday agreed', { ref: 'L-0002', stage: 'viewing', note: 'Saturday agreed' }],
  ['انقل L-0002 إلى معاينة؛ ملاحظة: اتفقنا على السبت', { ref: 'L-0002', stage: 'viewing', note: 'اتفقنا على السبت' }],
  ['انقل سارة إلى معاينه; ملاحظه: اتفقنا على بكرة', { target: 'سارة', stage: 'viewing', note: 'اتفقنا على بكرة' }],
  ['Move Sara to Viewing', { target: 'Sara', stage: 'viewing' }],
  ['Move 01012345678 to Viewing', { target: '01012345678', stage: 'viewing' }],
  ['انقل ٠١٠١٢٣٤٥٦٧٨ إلى معاينة', { target: '٠١٠١٢٣٤٥٦٧٨', stage: 'viewing' }],
  ['Add a note to Sara: Saturday agreed', { target: 'Sara', note: 'Saturday agreed' }],
  ['Add a note to Sara that she prefers mornings', { target: 'Sara', note: 'she prefers mornings' }],
  ['add note to L-1: call Sunday', { ref: 'L-1', note: 'call Sunday' }],
  ['note to L-0002: call Sunday', { ref: 'L-0002', note: 'call Sunday' }],
  ['ضيف ملاحظة لـ L-0002: كلمه الأحد', { ref: 'L-0002', note: 'كلمه الأحد' }],
  ['اكتب ملاحظة لـ منى علي: كلمها الأحد', { target: 'منى علي', note: 'كلمها الأحد' }],
  ['سجل ملاحظة لمنى: كلمها', { target: 'منى', note: 'كلمها' }],
  ['ضيف ملاحظة للعميل أحمد: مشغول', { target: 'أحمد', note: 'مشغول' }],
  ['غير حالة العميل أحمد لمرحلة التفاوض', { target: 'أحمد', stage: 'negotiation' }],
  ['انقل L-2 مرحلة معاينة', { ref: 'L-2', stage: 'viewing' }],
  ['انقل L-2 للتفاوض', { ref: 'L-2', stage: 'negotiation' }],
  ['انقل L-2 لمعاينة', { ref: 'L-2', stage: 'viewing' }],
  ['Move L-2 to viewing and add note: bring keys', { ref: 'L-2', stage: 'viewing', note: 'bring keys' }],
  ['انقل L-2 إلى معاينة وضيف ملاحظة: هات المفتاح', { ref: 'L-2', stage: 'viewing', note: 'هات المفتاح' }],
  ['Move L-2 to viewing, note: bring keys', { ref: 'L-2', stage: 'viewing', note: 'bring keys' }],
  ['Move L-2 to lost because too expensive', { ref: 'L-2', stage: 'lost', lostReason: 'too expensive' }],
  ['انقل L-2 إلى ضاعت عشان السعر', { ref: 'L-2', stage: 'lost', lostReason: 'السعر' }],
  ['غير L-2 إلى ما تمّتش السبب: السعر', { ref: 'L-2', stage: 'lost', lostReason: 'السعر' }],
  ['Move L-0002 to lost; reason: price; note: too high', { ref: 'L-0002', stage: 'lost', lostReason: 'price', note: 'too high' }],
  ['Move L-0002 to lost', { ref: 'L-0002', stage: 'lost' }],
  ['set L-3 as interested', { ref: 'L-3', stage: 'interested' }],
  ['L-3 is interested', { ref: 'L-3', stage: 'interested' }],
  ['خلي L-3 مهتم', { ref: 'L-3', stage: 'interested' }],
  ['خلي العميل أحمد مهتم', { target: 'أحمد', stage: 'interested' }],
])('understands %s', (text, result) => {
  expect(readLeadCommand(text)).toEqual(result);
});

test.each([
  ['new', 'new', 'جديد'], ['contacted', 'contacted', 'اتكلمنا'], ['interested', 'interested', 'مهتم'],
  ['viewing', 'viewing', 'معاينة'], ['negotiation', 'negotiation', 'تفاوض'], ['won', 'won', 'اتقفلت'],
  ['reservation', 'reservation', 'حجز'], ['future opportunity', 'future_opportunity', 'فرصة مستقبلية'],
  ['junk', 'junk', 'سبام'], ['spam', 'junk', 'غير صالح'],
])('moves to %s / Arabic word', (en, stage, ar) => {
  expect(readLeadCommand(`Move L-0002 to ${en}`)).toMatchObject({ ref: 'L-0002', stage });
  expect(readLeadCommand(`انقل L-0002 إلى ${ar}`)).toMatchObject({ ref: 'L-0002', stage });
});

test.each([
  'Change the lead to viewing', 'Move L-0002 to somewhere', 'انقل L-0002 إلى مكان', 'Move L-0002 to viewing tomorrow at 5',
  'Move L-0002 to viewing; reason: price', 'Move L-1 and L-2 to viewing', 'Sara is interested', 'خلي أحمد مهتم', 'the client is interested',
])('does not guess at %s', (text) => { expect(readLeadCommand(text)).toBeNull(); });

const searches = [
  'شقة في التجمع', 'فيلا للبيع في الشيخ زايد', '3 bedroom apartment in New Cairo', 'انقل الاثاث', 'note about price',
  'Change the price filter to 9M', 'Developer inventory in New Cairo', 'apartment ready to move in', 'شقة في المرحلة التانية',
  'villa with a sea view', 'Show unassigned leads', 'Show leads with no next step', 'متابعات متأخرة', 'مين لسه محدش كلمهم؟',
  'How many deals did we close?', 'L-0042', 'Find options for L-0042', 'ريسيل apartment في Mivida', 'Add lead Ahmed 01012345678',
  'office in Maadi for rent', 'دوبلكس متشطب في بيفرلي هيلز',
];
test.each(searches)('the search "%s" is never a command', (text) => {
  expect(readLeadCommand(text)).toBeNull();
  expect(mayBeClientCommand(text)).toBe(false);
});

test.each([
  'I called Mona and she wants to view MIR46 tomorrow', 'L-0002 مردش', 'كلمت أحمد النهارده ومهتم', 'العميل أحمد هيعاين بكرة',
  'Mona is not interested', 'Sara didn’t answer, call her back Sunday', 'فكرني أكلم منى الخميس', 'اتصلت بـ Ahmed no answer',
  'client Ahmed wants a discount', 'Move L-0002 to viewing tomorrow at 5',
])('asks the server about "%s"', (text) => { expect(mayBeClientCommand(text)).toBe(true); });

test('a report phrase wins over weak client words only', () => {
  expect(mayBeClientCommand('lead response time', true)).toBe(false);
  expect(mayBeClientCommand('L-2 كلمته', true)).toBe(true);
});

test.each([...commandExamples('en'), ...commandExamples('ar')])('the shown example works: %s', (example) => {
  expect(readLeadCommand(example)).not.toBeNull();
});

test('two codes are two clients; request ids are uuids', () => {
  expect(manyClients('L-1 and L-2')).toBe(true);
  expect(manyClients('L-1 then l-1')).toBe(false);
  expect(newRequestId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
