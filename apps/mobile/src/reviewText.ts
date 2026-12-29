import type { Lang } from '@wehdathub/shared';

// Strings of the review list and of what shows when something is shared into the app. Same wording as the website.
const TEXT = {
  ar: {
    title: 'رسايل واتساب', hint: 'اللي شاركته ولسه ما اتحفظش. محدش شايفه غيرك، وبيتمسح لوحده بعد 30 يوم.',
    forward: 'أو ابعت (Forward) رسايل وصور من واتساب للرقم {n} وهتظهر هنا في دقايق. لحد {max} وحدة في المرة، والوحدات لوحدها والليدز لوحدهم.', moreImport: 'أكتر من كده؟ استخدم استيراد واتساب.', moreLater: 'أكتر من كده؟ ابعت الباقي بعد 10 دقايق.', openImport: 'استيراد من واتساب',
    forwardLabel: 'ابعت من واتساب على',
    rulesTitle: 'قواعد التحويل من واتساب',
    rulesBtn: 'القواعد',
    rulesList: [
      'ابعت (Forward) رسايل وصور الوحدات أو الليدز للرقم ده، وهتظهر هنا في دقايق.',
      'لحد {max} وحدة في المرة، وبحد أقصى 30 صورة للوحدة (بتختار منهم 15 عند الحفظ والصور المكررة بتتشال لوحدها).',
      'ابعت الوحدات لوحدها والليدز لوحدهم — ما تخلطهمش في نفس التحويل.',
      'الرسايل محدش بيشوفها غيرك وبتتمسح لوحدها بعد 30 يوم.',
    ],
    all: 'الكل', unit: 'وحدات', lead: 'ليدز', unsure: 'مش واضح', looksUnit: 'شكلها وحدة', looksLead: 'شكلها ليد', emptyTab: 'مفيش حاجة هنا', emptyTabHint: 'الباقي في التابات التانية.',
    empty: 'مفيش حاجة مستنية', emptyHint: 'شارك رسالة أو صور من واتساب مع التطبيق واختار «احفظها للمراجعة».', refresh: 'حدّث',
    askTitle: 'تعمل إيه باللي شاركته؟', askPhotos: '{n} صور', keep: 'احفظها للمراجعة', unitNow: 'ضيفها وحدة دلوقتي', leadNow: 'ضيفها ليد دلوقتي',
    keeping: 'بنحفظ الصور {done} من {n}…', keepingText: 'بنحفظ…', kept: 'اتحفظت للمراجعة', keepFailed: 'الحفظ ما كملش. اللي اترفع مش هيترفع تاني.', retry: 'جرّب تاني', drop: 'سيبها',
    asUnit: 'ضيفها وحدة', asLead: 'ضيفها ليد', split: 'افصل أو ادمج', remove: 'شيلها', removed: 'اتشالت', undo: 'رجّعها',
    pick: 'اختار الصور اللي عايز تنقلها', withText: 'الرسالة كمان', moveTo: 'انقلهم لـ', newItem: 'عنصر جديد', photosN: '{n} صور', photo: 'صورة {n}', overCap: '{n} صورة · هتختار 15 عند الحفظ', batchUnits: 'مراجعة وحفظ الكل ({n})',
    move: 'انقل المختار', merge: 'ادمج الكل',
  },
  en: {
    title: 'WhatsApp messages', hint: 'What you shared and have not saved yet. Only you see it, and it is deleted after 30 days.',
    forward: 'Or forward messages and photos on WhatsApp to {n} and they appear here in minutes. Up to {max} units at a time, and units and clients separately.', moreImport: 'More than that? Use WhatsApp import.', moreLater: 'More than that? Forward the rest after 10 minutes.', openImport: 'WhatsApp import',
    forwardLabel: 'Forward on WhatsApp to',
    rulesTitle: 'WhatsApp forwarding rules',
    rulesBtn: 'Rules',
    rulesList: [
      'Forward messages and photos to this number and they appear here in minutes.',
      'Up to {max} units per forward and up to 30 photos per unit (you pick 15 when saving; duplicate photos are skipped automatically).',
      'Forward units and leads separately — do not mix them in one forward.',
      'Only you can see these messages, and they are deleted automatically after 30 days.',
    ],
    all: 'All', unit: 'Units', lead: 'Clients', unsure: 'Not sure', looksUnit: 'Looks like a unit', looksLead: 'Looks like a client', emptyTab: 'Nothing here', emptyTabHint: 'The rest is in the other tabs.',
    empty: 'Nothing waiting', emptyHint: 'Share a message or photos from WhatsApp to this app and choose “Save for later”.', refresh: 'Refresh',
    askTitle: 'What should we do with this?', askPhotos: '{n} photos', keep: 'Save for later', unitNow: 'Add as unit now', leadNow: 'Add as lead now',
    keeping: 'Saving photos, {done} of {n}…', keepingText: 'Saving…', kept: 'Saved to review later', keepFailed: 'Saving did not finish. Photos already sent will not be sent again.', retry: 'Try again', drop: 'Discard',
    asUnit: 'Add as unit', asLead: 'Add as lead', split: 'Split or merge', remove: 'Remove', removed: 'Removed', undo: 'Undo',
    pick: 'Pick the photos to move', withText: 'The message too', moveTo: 'Move them to', newItem: 'A new item', photosN: '{n} photos', photo: 'Photo {n}', overCap: '{n} photos · you’ll pick 15 when saving', batchUnits: 'Review & save all ({n})',
    move: 'Move selected', merge: 'Merge everything',
  },
};

export type ReviewText = typeof TEXT.ar;
export const rl = (lang: Lang): ReviewText => (lang === 'en' ? TEXT.en : TEXT.ar);
export { fill } from './unitFormText';
