// Whether the signed-in account is one person's. Kept outside React so plain text helpers can read it.
let solo = false;
export const setSoloAccount = (value: boolean): void => {
  solo = value;
};
export const isSoloAccount = (): boolean => solo;

/** Phrases used outside i18n that talk about an agency; longer ones sit above the shorter ones they contain. */
const PHRASES: [string, string][] = [
  ['لسه مفيش لوجو للشركة', 'لسه مفيش لوجو'], ['لوجو الشركة', 'اللوجو'], ['سطر عن الشركة', 'سطر عنك'], ['سطر الشركة', 'سطرك'],
  ['«عن الشركة»', '«عنّي»'], ['عدّل وصف الكمبوند لشركتك', 'عدّل وصف الكمبوند'],
  ['صاحب الشركة بس يقدر يرفع اللوجو. اطلب منه يضيفه.', ''],
  ['رقم الشركة', 'رقم المكتب'], ['لكل البروكرز في الشركة', 'لكل إعلاناتك'], ['زيارة الشركة', 'زيارة المكتب'],
  ['Edit the compound text for your agency', 'Edit the compound description'],
  ['Only the agency owner can upload the logo. Ask them to add it.', ''],
  ['No agency logo yet', 'No logo yet'], ['Agency logo', 'Logo'], ['Agency bio', 'Your bio'], ['Agency line', 'Your line'], ['Agency number', 'Office number'],
  ['About us', 'About me'],
  ['for every broker in the agency', 'for all your ads'], ['your agency', 'yourself'], ['The agency owner can add it', 'You can add it'],
];
export const soloText = (text: string): string => (solo ? PHRASES.reduce((out, [from, to]) => out.split(from).join(to), text) : text);
