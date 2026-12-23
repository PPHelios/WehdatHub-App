/**
 * @format
 */

import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import notifee from '@notifee/react-native';
import { onLeadAlertEvent } from './src/leadAlert';
import App from './App';
import { CrashGuard } from './src/components/CrashGuard';
import { name as appName } from './app.json';

// Presses on a new-lead alert's buttons while the app is closed or in the background.
notifee.onBackgroundEvent(onLeadAlertEvent);

AppRegistry.registerComponent(appName, () => () => <CrashGuard><App /></CrashGuard>);
