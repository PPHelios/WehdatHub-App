// The test account's Main / Staging switch: the choice is kept on the phone, and each server keeps its own sign-in.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { toast } from './components/Toast';
import { isStaging, setStagingServer } from './config';

const KEY = 'wehdathub.staging';
/** Sample phone numbers may belong to real people: no call or WhatsApp leaves the app on staging. */
const LEAVES_APP = /^(tel:|whatsapp:|https:\/\/(wa\.me|api\.whatsapp\.com)\/)/i;
const openURL = Linking.openURL.bind(Linking);

function apply(staging: boolean) {
  setStagingServer(staging);
  Linking.openURL = (url: string) => {
    if (!isStaging() || !LEAVES_APP.test(url)) return openURL(url);
    toast('Calls and WhatsApp are off on staging · المكالمات والواتساب مقفولين', true);
    return Promise.resolve();
  };
}

export async function loadServer() {
  apply((await AsyncStorage.getItem(KEY).catch(() => null)) === '1');
}

export async function saveServer(staging: boolean) {
  await AsyncStorage.setItem(KEY, staging ? '1' : '0');
  apply(staging);
}
