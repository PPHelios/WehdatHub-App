import type { AssistantMode } from '@wehdathub/shared';
import { ownerTabs } from './ownerDash';
import { usePrefs } from './prefs';

type Navigate = { navigate: (...args: never[]) => void };

/** The Search tab is one of the broker's: an owner who follows a link to it goes back to working as a broker. */
const toSearchTab = (nav: Navigate, params?: object) => {
  if (ownerTabs.shown) usePrefs.getState().setWorkAsBroker(true);
  (nav.navigate as (...a: unknown[]) => void)('Tabs', { screen: 'Search', ...(params ? { params } : null) });
};

/** The old Ask screen is gone: a link to it opens the Search tab in Primary mode (`at` makes a repeat link count as new). */
export const openPrimarySearch = (nav: Navigate) =>
  toSearchTab(nav, { mode: 'primary' satisfies AssistantMode, at: Date.now() });

/** Opens the assistant (the Search tab) as it is. */
export const openAssistant = (nav: Navigate) => toSearchTab(nav);
