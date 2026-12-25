const MAIN_URL = 'https://wehdathub.com';
const STAGING_URL = 'https://staging.wehdathub.com';
/** The server the app talks to. Only the test account can change it (src/server.ts). */
export let API_BASE_URL = MAIN_URL;
export const isStaging = () => API_BASE_URL === STAGING_URL;
export const setStagingServer = (on: boolean) => { API_BASE_URL = on ? STAGING_URL : MAIN_URL; };
export const APP_VERSION = '0.2.0';
export const APP_BUILD = '0';
/** Quick fixes without a store update (src/appFixes.ts). The release workflow turns it on only when it also builds in the key that checks them. */
export const APP_FIXES: boolean = false;
