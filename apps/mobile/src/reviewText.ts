import type { Lang } from '@wehdathub/shared';

// Strings of the review list and of what shows when something is shared into the app. Same wording as the website.
const TEXT = {
  ar: {
    title: 'مستني المراجعة', hint: 'اللي شاركته ولسه ما اتحفظش. محدش شايفه غيرك، وبيتمسح لوحده بعد 30 يوم.',
    forward: 'أو ابعت (Forward) رسايل وصور من واتساب للرقم {n} وهتظهر هنا بعد ثواني.',
    empty: 'مفيش حاجة مستنية', emptyHint: 'شارك رسالة أو صور من واتساب مع التطبيق واختار «احفظها للمراجعة».', refresh: 'حدّث',
    askTitle: 'تعمل إيه باللي شاركته؟', askPhotos: '{n} صور', keep: 'احفظها للمراجعة', unitNow: 'ضيفها وحدة دلوقتي', leadNow: 'ضيفها ليد دلوقتي',
    keeping: 'بنحفظ الصور {done} من {n}…', keepingText: 'بنحفظ…', kept: 'اتحفظت للمراجعة', keepFailed: 'الحفظ ما كملش. اللي اترفع مش هيترفع تاني.', retry: 'جرّب تاني', drop: 'سيبها',
    asUnit: 'ضيفها وحدة', asLead: 'ضيفها ليد', split: 'افصل أو ادمج', remove: 'شيلها', removed: 'اتشالت', undo: 'رجّعها',
    pick: 'اختار الصور اللي عايز تنقلها', withText: 'الرسالة كمان', moveTo: 'انقلهم لـ', newItem: 'عنصر جديد', photosN: '{n} صور', photo: 'صورة {n}',
    move: 'انقل المختار', merge: 'ادمج الكل',
  },
  en: {
    title: 'To review', hint: 'What you shared and have not saved yet. Only you see it, and it is deleted after 30 days.',
    forward: 'Or forward messages and photos on WhatsApp to {n} and they appear here in a few seconds.',
    empty: 'Nothing waiting', emptyHint: 'Share a message or photos from WhatsApp to this app and choose “Save for later”.', refresh: 'Refresh',
    askTitle: 'What should we do with this?', askPhotos: '{n} photos', keep: 'Save for later', unitNow: 'Add as unit now', leadNow: 'Add as lead now',
    keeping: 'Saving photos, {done} of {n}…', keepingText: 'Saving…', kept: 'Saved to review later', keepFailed: 'Saving did not finish. Photos already sent will not be sent again.', retry: 'Try again', drop: 'Discard',
    asUnit: 'Add as unit', asLead: 'Add as lead', split: 'Split or merge', remove: 'Remove', removed: 'Removed', undo: 'Undo',
    pick: 'Pick the photos to move', withText: 'The message too', moveTo: 'Move them to', newItem: 'A new item', photosN: '{n} photos', photo: 'Photo {n}',
    move: 'Move selected', merge: 'Merge everything',
  },
};

export type ReviewText = typeof TEXT.ar;
export const rl = (lang: Lang): ReviewText => (lang === 'en' ? TEXT.en : TEXT.ar);
export { fill } from './unitFormText';
