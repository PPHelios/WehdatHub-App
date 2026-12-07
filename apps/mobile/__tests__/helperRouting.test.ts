import { isHelperCommand, isHelperQuestion, shouldUseAssistantEndpoint } from '../src/assistant/routing';

// The same wordings as the server's phrase bank that the app would otherwise take as a command or ask to clarify.
const QUESTIONS = ['ايه المطلوب مني', 'ايه اللي ورايا النهارده', 'what do i have today', 'ايه اللي متأخر عندي', 'overdue follow ups',
  'مين المفروض اكلمه', 'مين لازم أكلمه النهارده', 'who should i call today', 'كام ليد جديد الشهر ده', 'مين مهتم', 'interested leads',
  'مين في التفاوض', 'leads in negotiation', 'مين حاجز', 'reserved leads', 'مين ضاع', 'lead status',
  'المعاينة الجاية امتى', 'معاينتي الجاية', 'next showing', 'معاينات متأخرة', 'past viewings', 'معاينات متسجلتش نتيجتها', 'معايناتي',
  'عندي معاينات النهارده', 'على عنده معاينة النهارده؟', 'معاينات على الأسبوع ده', 'does Ali have a showing today', "Ali's viewings this week"];

it('sends helper questions to the server', () => {
  expect(QUESTIONS.filter((q) => !shouldUseAssistantEndpoint(q, 'auto'))).toEqual([]);
});
it('leaves commands alone', () => {
  expect(['ضيف ملاحظة لـ منى: كلمها الأحد', 'خلي العميل أحمد مهتم', 'Move L-0002 to viewing'].filter(isHelperQuestion)).toEqual([]);
});

test('commands the server previews are recognised, client sentences are not', () => {
  const { isHelperCommand } = require('../src/assistant/routing');
  for (const q of ['remind me to call Client Five tomorrow at 3 pm', 'I called Ahmed, no answer', 'cancel the viewing for Mona', 'assign Ahmed to Sara', 'nudge Sara about Ahmed', 'خلي معاينة لـ أحمد بكرة 3 العصر', 'كلمت أحمد ومردش', 'call Ahmed no answer', 'I called Ahmed and no one answered', 'كلمت أحمد ومفيش ردّ عليا', 'اتصلت بـ أحمد ومرضيش يرد', 'فكرني أكلم أحمد بكرة الساعة 3 العصر', 'حدد معاينة لـ أحمد بكرة الساعة 3 العصر']) expect(isHelperCommand(q)).toBe(true);
  for (const q of ['my client wants a villa', 'Ahmed wants to view a villa']) expect(isHelperCommand(q)).toBe(false);
});

test('move a client to a broker or a stage goes to the server; the server decides which', () => {
  const { isHelperCommand } = require('../src/assistant/routing');
  for (const q of ['move qa lead to maya', 'move qa deal to mayar', 'Move QA Lead to Maya', 'move qa lead to interested', 'move qa lead to مهتم'])
    expect(isHelperCommand(q)).toBe(true);
});

test('add lead goes to the server', () => {
  expect(isHelperCommand('add a new lead')).toBe(true);
  expect(isHelperCommand('ضيف ليد')).toBe(true);
});

test.each(['viewing', 'showing'])('accepts %s in questions and commands', (term) => {
  expect(isHelperQuestion(`When is my next ${term}?`)).toBe(true);
  expect(isHelperCommand(`Cancel the ${term} for Mona`)).toBe(true);
});

test('helper commands fold Arabic letter variants (إ/أ/ا) before matching', () => {
  expect(isHelperCommand('فكرني إكلم أحمد بكرة الساعة 3 العصر')).toBe(true);
});
