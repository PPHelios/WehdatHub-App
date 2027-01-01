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
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const store = new Map();
    return {
      getString: jest.fn((k) => (store.has(k) ? store.get(k) : undefined)),
      set: jest.fn((k, v) => { store.set(k, String(v)); }),
      remove: jest.fn((k) => { store.delete(k); }),
      clearAll: jest.fn(() => { store.clear(); }),
    };
  },
}));
jest.mock('react-native-image-picker', () => ({ launchImageLibrary: jest.fn().mockResolvedValue({ assets: [] }), launchCamera: jest.fn().mockResolvedValue({ assets: [] }) }));
jest.mock('@react-native-documents/picker', () => ({ pick: jest.fn().mockResolvedValue([]), types: { images: 'image/*' }, isErrorWithCode: jest.fn(() => false), errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' } }));
jest.mock('@hot-updater/react-native', () => ({ HotUpdater: { init: jest.fn() } }));
jest.mock('react-native-share', () => ({ __esModule: true, default: { open: jest.fn().mockResolvedValue({}) } }));
jest.mock('@react-native-clipboard/clipboard', () => ({ __esModule: true, default: { setString: jest.fn() } }));
jest.mock('@notifee/react-native', () => ({ __esModule: true, AndroidImportance: { HIGH: 4, LOW: 2 }, AndroidVisibility: { PRIVATE: 0, PUBLIC: 1 }, TriggerType: { TIMESTAMP: 0 }, AuthorizationStatus: { DENIED: 0 }, EventType: { PRESS: 1, ACTION_PRESS: 2 }, default: { cancelAllNotifications: jest.fn().mockResolvedValue(null), setBadgeCount: jest.fn().mockResolvedValue(null), createChannel: jest.fn().mockResolvedValue('new-leads'), displayNotification: jest.fn().mockResolvedValue(null), cancelNotification: jest.fn().mockResolvedValue(null), getNotificationSettings: jest.fn().mockResolvedValue({ authorizationStatus: 1 }), createTriggerNotification: jest.fn().mockResolvedValue('id'), getInitialNotification: jest.fn().mockResolvedValue(null), onForegroundEvent: jest.fn(() => () => undefined), onBackgroundEvent: jest.fn() } }));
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

jest.mock('react-native-keyboard-controller', () => {
  const React = require('react');
  const { ScrollView, Text, View } = require('react-native');
  const Toolbar = ({ children }) => React.createElement(View, { testID: 'keyboard-toolbar' }, children);
  Toolbar.Prev = () => null;
  Toolbar.Next = () => null;
  Toolbar.Done = ({ text }) => (text ? React.createElement(Text, null, text) : null);
  Toolbar.Content = ({ children }) => children ?? null;
  Toolbar.Background = ({ children }) => children ?? null;
  Toolbar.Group = ({ children }) => children ?? null;
  return {
    KeyboardAwareScrollView: ScrollView,
    KeyboardProvider: ({ children }) => children,
    KeyboardToolbar: Toolbar,
  };
});

// Screens that open a Sheet need safe area values in tests.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@dr.pogodin/react-native-fs', () => ({ unlink: jest.fn(async () => undefined), CachesDirectoryPath: '/cache' }));

// Explicit RevenueCat mock (no jest.requireActual spread — stays forward-compatible with SDK v12).
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  LOG_LEVEL: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR', VERBOSE: 'VERBOSE' },
  PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', SIX_MONTH: 'SIX_MONTH', CUSTOM: 'CUSTOM' },
  PURCHASES_ERROR_CODE: {
    PURCHASE_CANCELLED_ERROR: '1',
    STORE_PROBLEM_ERROR: '2',
    PURCHASE_NOT_ALLOWED_ERROR: '3',
    PURCHASE_INVALID_ERROR: '4',
    PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR: '5',
    PRODUCT_ALREADY_PURCHASED_ERROR: '6',
    RECEIPT_ALREADY_IN_USE_ERROR: '7',
    INVALID_RECEIPT_ERROR: '8',
    MISSING_RECEIPT_FILE_ERROR: '9',
    NETWORK_ERROR: '10',
    INVALID_CREDENTIALS_ERROR: '11',
    OPERATION_ALREADY_IN_PROGRESS_ERROR: '15',
    INVALID_APP_USER_ID_ERROR: '14',
    INSUFFICIENT_PERMISSIONS_ERROR: '13',
    PAYMENT_PENDING_ERROR: '20',
    OFFLINE_CONNECTION_ERROR: '35',
    SIGNATURE_VERIFICATION_ERROR: '36',
  },
  default: {
    configure: jest.fn(),
    setLogLevel: jest.fn().mockResolvedValue(undefined),
    setLogHandler: jest.fn(),
    addShouldPurchasePromoProductListener: jest.fn(),
    addCustomerInfoUpdateListener: jest.fn(),
    removeCustomerInfoUpdateListener: jest.fn(),
    isAnonymous: jest.fn().mockResolvedValue(true),
    getAppUserID: jest.fn().mockResolvedValue('$RCAnonymousID:test'),
    logIn: jest.fn().mockResolvedValue({ customerInfo: { entitlements: { active: {} } }, created: false }),
    logOut: jest.fn().mockResolvedValue({ entitlements: { active: {} } }),
    getOfferings: jest.fn().mockResolvedValue({ current: null, all: {} }),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn().mockResolvedValue({ entitlements: { active: {} } }),
    getCustomerInfo: jest.fn().mockResolvedValue({ entitlements: { active: {} } }),
  },
}));
