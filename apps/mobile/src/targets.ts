import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParams } from './navigation';
import { openAssistant } from './searchLink';

export interface TargetExtra { unitCode?: string }

/** The server's page targets (first steps, daily tips and the sample office's tour) on the app's screens. A target that is not here is left out. */
export const OPEN: Record<string, (nav: NativeStackNavigationProp<RootStackParams>, extra?: TargetExtra) => void> = {
  home: (nav) => openAssistant(nav),
  search: (nav) => openAssistant(nav),
  search_primary: (nav) => { openAssistant(nav); },
  unit_new: (nav) => nav.navigate('AddUnit'),
  unit_share: (nav, extra) => (extra?.unitCode ? nav.navigate('Unit', { code: extra.unitCode, highlight: 'share' }) : nav.navigate('AddUnit')),
  units: (nav) => nav.navigate('UnitsList'),
  import: (nav) => nav.navigate('WhatsAppImport'),
  compare: (nav) => nav.navigate('Compare'),
  units_no_photos: (nav) => nav.navigate('UnitsList', { missingPhotos: true }),
  units_missing: (nav) => nav.navigate('UnitsConfirm', { initialTab: 'details' }),
  lead_new: (nav) => nav.navigate('NewLead'),
  leads: (nav) => nav.navigate('LeadsList'),
  leads_unassigned: (nav) => nav.navigate('LeadsList', { queue: 'unassigned' }),
  leads_late: (nav) => nav.navigate('LeadsList', { tab: 'overdue_calls' }),
  calendar: (nav) => nav.navigate('Calendar'),
  reports: (nav) => nav.navigate('Dashboard'),
  owners: (nav) => nav.navigate('Owners'),
  team: (nav) => nav.navigate('Team'),
  team_invite: (nav) => nav.navigate('Invite'),
  team_style: (nav) => nav.navigate('Team'),
  team_rules: (nav) => nav.navigate('AdminHub', { initialTab: 'rules' }),
  agency_logo: (nav) => nav.navigate('SettingsHub', { initialTab: 'business' }),
  profile_photo: (nav) => nav.navigate('SettingsHub', { initialTab: 'app' }),
  agency_permissions: (nav) => nav.navigate('SettingsHub', { initialTab: 'business' }),
  ai_credits: (nav) => nav.navigate('SettingsHub', { initialTab: 'plan' }),
  notifications_setup: (nav) => nav.navigate('SettingsHub', { initialTab: 'notifications' }),
  fx_rates: (nav) => nav.navigate('SettingsHub', { initialTab: 'business' }),
  map: (nav) => nav.navigate('MapList'),
  support: (nav) => nav.navigate('Support'),
  telegram: (nav) => nav.navigate('ConnectTelegram'),
};
