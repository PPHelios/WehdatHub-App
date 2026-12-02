import { readLeadCommand } from '../src/components/SearchLeadAction';

test.each([
  ['Move L-0002 to viewing; note: Saturday agreed', 'Saturday agreed'],
  ['انقل L-0002 إلى معاينة؛ ملاحظة: اتفقنا على السبت', 'اتفقنا على السبت'],
])('keeps the exact target, stage and note in %s', (command, note) => {
  expect(readLeadCommand(command)).toMatchObject({ ref: 'L-0002', stage: 'viewing', note });
});

test.each(['ضاعت', 'ما تمّتش'])('accepts %s as the lost stage', (stage) => {
  expect(readLeadCommand(`انقل L-0002 إلى ${stage}؛ السبب: السعر`)).toMatchObject({
    ref: 'L-0002', stage: 'lost', lostReason: 'السعر',
  });
});

test('requires an exact target and a reason when closing a lead as lost', () => {
  expect(readLeadCommand('Move L-0002 to lost')).toBe('incomplete');
  expect(readLeadCommand('Change the lead to viewing')).toBe('incomplete');
  expect(readLeadCommand('Change the price filter to 9M')).toBeNull();
  expect(readLeadCommand('Developer inventory in New Cairo')).toBeNull();
});

test.each([
  ['Move Sara to Viewing', { target: 'Sara', stage: 'viewing' }],
  ['Move 01012345678 to Viewing', { target: '01012345678', stage: 'viewing' }],
  ['Add a note to Sara: Saturday agreed', { target: 'Sara', note: 'Saturday agreed' }],
  ['Add a note to Sara that she prefers mornings', { target: 'Sara', note: 'she prefers mornings' }],
  ['انقل ٠١٠١٢٣٤٥٦٧٨ إلى معاينة', { target: '٠١٠١٢٣٤٥٦٧٨', stage: 'viewing' }],
])('keeps the lookup target in %s', (text, result) => {
  expect(readLeadCommand(text)).toMatchObject(result);
});

test('Egyptian spelling preserves the original name and note', () => {
  expect(readLeadCommand('انقل سارة إلى معاينه; ملاحظه: اتفقنا على بكرة')).toEqual({
    target: 'سارة', stage: 'viewing', note: 'اتفقنا على بكرة', lostReason: undefined,
  });
});

const stageWords: [string, string, string][] = [
  ['new', 'new', 'جديد'], ['contacted', 'contacted', 'اتكلمنا'], ['interested', 'interested', 'مهتم'],
  ['viewing', 'viewing', 'معاينة'], ['negotiation', 'negotiation', 'تفاوض'], ['won', 'won', 'اتقفلت'],
  ['reservation', 'reservation', 'حجز'], ['future opportunity', 'future_opportunity', 'فرصة مستقبلية'],
  ['junk', 'junk', 'سبام'], ['spam', 'junk', 'غير صالح'],
];

test.each(stageWords)('moves to %s / Arabic word', (en, stage, ar) => {
  expect(readLeadCommand(`Move L-0002 to ${en === 'future opportunity' ? 'future_opportunity' : en}`)).toMatchObject({ ref: 'L-0002', stage });
  expect(readLeadCommand(`انقل L-0002 إلى ${ar}`)).toMatchObject({ ref: 'L-0002', stage });
});

test('lost works in both languages with a reason', () => {
  expect(readLeadCommand('Move L-0002 to lost; reason: price')).toMatchObject({ stage: 'lost', lostReason: 'price' });
  expect(readLeadCommand('غير L-0002 إلى ضاعت؛ السبب: السعر')).toMatchObject({ stage: 'lost', lostReason: 'السعر' });
});

test('note only, both languages', () => {
  expect(readLeadCommand('note to L-0002: call Sunday')).toEqual({ ref: 'L-0002', note: 'call Sunday' });
  expect(readLeadCommand('ضيف ملاحظة لـ L-0002: كلمه الأحد')).toEqual({ ref: 'L-0002', note: 'كلمه الأحد' });
  expect(readLeadCommand('ضيف ملاحظة لـ منى علي: كلمها الأحد')).toEqual({ target: 'منى علي', note: 'كلمها الأحد' });
});

test('incomplete commands are flagged, never guessed', () => {
  expect(readLeadCommand('Move L-0002 to lost')).toBe('incomplete');
  expect(readLeadCommand('Move L-0002 to viewing; reason: price')).toBe('incomplete');
  expect(readLeadCommand('Move L-0002 to somewhere')).toBe('incomplete');
  expect(readLeadCommand('انقل L-0002 إلى مكان')).toBe('incomplete');
});

test.each(['شقة في التجمع', 'فيلا للبيع في الشيخ زايد', '3 bedroom apartment in New Cairo', 'انقل الاثاث', 'note about price'])(
  'plain search text %s is not a command', (text) => { expect(readLeadCommand(text)).toBeNull(); },
);
