import { t } from '../src/i18n';
import { setSoloAccount, soloText } from '../src/soloAccount';

afterEach(() => setSoloAccount(false));

test('a one-person account reads about itself, not about an agency', () => {
  expect(t('en', 'hb_agencyDash')).toBe('Agency Dashboard');
  setSoloAccount(true);
  expect(t('en', 'hb_agencyDash')).toBe('My dashboard');
  expect(t('ar', 'dashboard')).toBe('ملخصي');
  expect(soloText('لسه مفيش لوجو للشركة')).toBe('لسه مفيش لوجو');
});
