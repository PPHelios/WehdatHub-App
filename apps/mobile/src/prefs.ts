import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { AdOptions, AdPlatform, Lang } from '@wehdathub/shared';

export type Appearance = 'system' | 'light' | 'dark';
const KEY = 'wehdathub.prefs';
/** Prepare ad choices per platform, and the platform used last (same shape as the web's aq_ad_prefs cookie). */
export type AdPrefs = { last?: AdPlatform } & Partial<Record<AdPlatform, Omit<AdOptions, 'platform'>>>;

interface PrefsState {
  appearance: Appearance;
  /** The language of messages, links and flyers made for clients (not the app's own language). */
  clientLang: Lang;
  /** Which More groups the person opened or closed (a group missing here uses its default). */
  navOpen: Record<string, boolean>;
  adPrefs: AdPrefs;
  /** The agency logo on photos sent to a client (unit share sheet). */
  photoLogo: boolean;
  /** The platform owner chose to see the broker's own tabs instead of the owner pages (kept on this phone; means nothing for anyone else). */
  workAsBroker: boolean;
  /** The saved choices have been read (or could not be): before that the owner's choice is not known. */
  loaded: boolean;
  load: () => Promise<void>;
  setAppearance: (a: Appearance) => void;
  setClientLang: (l: Lang) => void;
  setGroupOpen: (key: string, open: boolean) => void;
  setAdPrefs: (o: AdOptions) => void;
  setPhotoLogo: (on: boolean) => void;
  setWorkAsBroker: (on: boolean) => void;
}

const save = (s: Pick<PrefsState, 'appearance' | 'clientLang' | 'navOpen' | 'adPrefs' | 'photoLogo' | 'workAsBroker'>) => AsyncStorage.setItem(KEY, JSON.stringify({ appearance: s.appearance, clientLang: s.clientLang, navOpen: s.navOpen, adPrefs: s.adPrefs, photoLogo: s.photoLogo, workAsBroker: s.workAsBroker })).catch(() => undefined);

/** Phone-only choices: Appearance (System unless picked) and the language used for what is sent to clients. */
export const usePrefs = create<PrefsState>((set, get) => ({
  appearance: 'system',
  clientLang: 'ar',
  navOpen: {},
  adPrefs: {},
  photoLogo: false,
  workAsBroker: false,
  loaded: false,
  async load() {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      const p = raw ? JSON.parse(raw) : null;
      if (p) set({ appearance: p.appearance === 'light' || p.appearance === 'dark' ? p.appearance : 'system', clientLang: p.clientLang === 'en' ? 'en' : 'ar', navOpen: p.navOpen && typeof p.navOpen === 'object' ? Object.fromEntries(Object.entries(p.navOpen).filter(([, v]) => typeof v === 'boolean')) as Record<string, boolean> : {}, adPrefs: p.adPrefs && typeof p.adPrefs === 'object' ? p.adPrefs : {}, photoLogo: p.photoLogo === true, workAsBroker: p.workAsBroker === true });
    } catch {
      /* unreadable storage keeps the defaults */
    }
    set({ loaded: true });
  },
  setAppearance(appearance) { set({ appearance }); save(get()); },
  setClientLang(clientLang) { set({ clientLang }); save(get()); },
  setGroupOpen(key, open) { set({ navOpen: { ...get().navOpen, [key]: open } }); save(get()); },
  setAdPrefs({ platform, ...rest }) { set({ adPrefs: { ...get().adPrefs, last: platform, [platform]: rest } }); save(get()); },
  setPhotoLogo(photoLogo) { set({ photoLogo }); save(get()); },
  setWorkAsBroker(workAsBroker) { set({ workAsBroker }); save(get()); },
}));

export const clientLang = (): Lang => usePrefs.getState().clientLang;
/** What a client gets: the language set on that lead first, then the broker's own setting. */
export const leadLang = (lead: { lang?: 'ar' | 'en' | null }): Lang => (lead.lang === 'ar' || lead.lang === 'en' ? lead.lang : clientLang());
