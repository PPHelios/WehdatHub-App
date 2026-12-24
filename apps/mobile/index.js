/**
 * @format
 */

import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import notifee from '@notifee/react-native';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import { onLeadAlertEvent } from './src/leadAlert';
import { onBackgroundMessage } from './src/push';
import App from './App';
import { CrashGuard } from './src/components/CrashGuard';
import { name as appName } from './app.json';

// Presses on a new-lead alert's buttons while the app is closed or in the background.
notifee.onBackgroundEvent(onLeadAlertEvent);

// A lead alert that arrives while the app is closed must be handled before React mounts.
try {
  setBackgroundMessageHandler(getMessaging(), onBackgroundMessage);
} catch {
  // A build without Firebase settings has no alerts.
}

AppRegistry.registerComponent(appName, () => () => <CrashGuard><App /></CrashGuard>);
