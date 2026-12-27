/* eslint-env jest */
require('react-native-gesture-handler/jestSetup');
require('react-native-reanimated').setUpTests();
jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY', WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: 'WHEN_PASSCODE_SET_THIS_DEVICE_ONLY' },
  ACCESS_CONTROL: { BIOMETRY_ANY_OR_DEVICE_PASSCODE: 'BIOMETRY_ANY_OR_DEVICE_PASSCODE' },
  getGenericPassword: jest.fn().mockResolvedValue(false),
  setGenericPassword: jest.fn().mockResolvedValue({}),
  resetGenericPassword: jest.fn().mockResolvedValue(true),
  isPasscodeAuthAvailable: jest.fn().mockResolvedValue(true),
  getSupportedBiometryType: jest.fn().mockResolvedValue(null),
}));

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k) => (store.has(k) ? store.get(k) : null)),
      setItem: jest.fn(async (k, v) => { store.set(k, v); }),
      removeItem: jest.fn(async (k) => { store.delete(k); }),
      clear: jest.fn(async () => { store.clear(); }),
    },
  };
});
jest.mock('react-native-image-picker', () => ({ launchImageLibrary: jest.fn().mockResolvedValue({ assets: [] }), launchCamera: jest.fn().mockResolvedValue({ assets: [] }) }));
jest.mock('@react-native-documents/picker', () => ({ pick: jest.fn().mockResolvedValue([]), types: { images: 'image/*' }, isErrorWithCode: jest.fn(() => false), errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' } }));
jest.mock('@hot-updater/react-native', () => ({ HotUpdater: { init: jest.fn() } }));
jest.mock('react-native-share', () => ({ __esModule: true, default: { open: jest.fn().mockResolvedValue({}) } }));
jest.mock('@react-native-clipboard/clipboard', () => ({ __esModule: true, default: { setString: jest.fn() } }));
jest.mock('@notifee/react-native', () => ({ __esModule: true, AndroidImportance: { HIGH: 4, LOW: 2 }, TriggerType: { TIMESTAMP: 0 }, AuthorizationStatus: { DENIED: 0 }, EventType: { PRESS: 1, ACTION_PRESS: 2 }, default: { cancelAllNotifications: jest.fn().mockResolvedValue(null), setBadgeCount: jest.fn().mockResolvedValue(null), createChannel: jest.fn().mockResolvedValue('new-leads'), displayNotification: jest.fn().mockResolvedValue(null), cancelNotification: jest.fn().mockResolvedValue(null), getNotificationSettings: jest.fn().mockResolvedValue({ authorizationStatus: 1 }), createTriggerNotification: jest.fn().mockResolvedValue('id'), getInitialNotification: jest.fn().mockResolvedValue(null), onForegroundEvent: jest.fn(() => () => undefined), onBackgroundEvent: jest.fn() } }));
jest.mock('react-native-nitro-sound', () => ({ __esModule: true, default: { startRecorder: jest.fn(), stopRecorder: jest.fn() } }));
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  return { WebView: React.forwardRef((props, ref) => { React.useImperativeHandle(ref, () => ({ injectJavaScript: jest.fn() })); return React.createElement(View, { testID: props.testID, onMessage: props.onMessage, originWhitelist: props.originWhitelist }); }) };
});
jest.mock('@react-native-firebase/app', () => ({ getApps: jest.fn(() => []), initializeApp: jest.fn().mockResolvedValue({}) }));
jest.mock('@react-native-firebase/analytics', () => ({ getAnalytics: jest.fn(() => ({})), logEvent: jest.fn(), logScreenView: jest.fn(), setAnalyticsCollectionEnabled: jest.fn().mockResolvedValue(null) }));
jest.mock('@react-native-firebase/crashlytics', () => ({ getCrashlytics: jest.fn(() => ({})), recordError: jest.fn(), setAttribute: jest.fn().mockResolvedValue(null), setUserId: jest.fn().mockResolvedValue(null), setCrashlyticsCollectionEnabled: jest.fn().mockResolvedValue(null) }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(() => () => undefined) } }));
jest.mock('@react-native-firebase/messaging', () => ({ getMessaging: jest.fn(() => ({})), getToken: jest.fn().mockResolvedValue('t'.repeat(30)), deleteToken: jest.fn().mockResolvedValue(undefined), requestPermission: jest.fn().mockResolvedValue(1), onMessage: jest.fn(() => () => undefined), onNotificationOpenedApp: jest.fn(() => () => undefined), onTokenRefresh: jest.fn(() => () => undefined), getInitialNotification: jest.fn().mockResolvedValue(null), setBackgroundMessageHandler: jest.fn() }));

jest.mock('@wehdathub/meta-events', () => ({ metaSignedUp: jest.fn() }));
jest.mock('@wehdathub/contact-picker', () => ({ pickContact: jest.fn().mockResolvedValue(null) }));
jest.mock('@bam.tech/react-native-image-resizer', () => ({ __esModule: true, default: { createResizedImage: jest.fn(async (uri) => ({ uri: `${uri}.min.jpg`, name: 'x.jpg', size: 1000 })) } }));
jest.mock('react-native-haptic-feedback', () => ({ __esModule: true, trigger: jest.fn(), default: { trigger: jest.fn() } }));
jest.mock('@callstack/liquid-glass', () => {
  const { View } = require('react-native');
  return { __esModule: true, isLiquidGlassSupported: false, LiquidGlassView: View };
});

// Screens that open a Sheet need safe area values in tests.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@dr.pogodin/react-native-fs', () => ({ unlink: jest.fn(async () => undefined), CachesDirectoryPath: '/cache' }));
