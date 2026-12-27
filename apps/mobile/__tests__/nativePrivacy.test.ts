// Node built-ins are not in the mobile tsconfig; the test runs under Jest on Node.
export {}; // a module, so its names stay local to this file
declare const __dirname: string;

const { readFileSync } = require('fs');
const { join } = require('path');

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

test('usage analytics stay off until the app turns them on, and never use the advertising ID', () => {
  const cfg = JSON.parse(read('firebase.json'))['react-native'];
  expect(cfg.analytics_auto_collection_enabled).toBe(false);
  expect(cfg.google_analytics_adid_collection_enabled).toBe(false);
  expect(read('android/app/src/main/AndroidManifest.xml')).toMatch(/com\.google\.android\.gms\.permission\.AD_ID" tools:node="remove"/);
});

test('the iPhone privacy file names what the app collects, with no tracking', () => {
  const privacy = read('ios/WehdatHub/PrivacyInfo.xcprivacy');
  for (const type of ['Name', 'PhoneNumber', 'EmailAddress', 'DeviceID', 'ProductInteraction', 'CrashData']) {
    expect(privacy).toContain(`<string>NSPrivacyCollectedDataType${type}</string>`);
  }
  expect(privacy).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
});

test('every iPhone permission text says why', () => {
  expect(read('ios/WehdatHub/Info.plist')).not.toMatch(/UsageDescription<\/key>\s*<string>\s*<\/string>/);
});

test('IAP native config: PurchaseHistory privacy label, Android singleTop, iOS IAP capability, and v11 SDK pin', () => {
  const privacy = read('ios/WehdatHub/PrivacyInfo.xcprivacy');
  expect(privacy).toContain('<string>NSPrivacyCollectedDataTypePurchaseHistory</string>');
  expect(read('android/app/src/main/AndroidManifest.xml')).toContain('android:launchMode="singleTop"');
  expect(read('android/app/src/main/AndroidManifest.xml')).not.toContain('android:launchMode="singleTask"');
  expect(read('ios/WehdatHub.xcodeproj/project.pbxproj')).toMatch(/com\.apple\.InAppPurchase\s*=\s*\{\s*enabled\s*=\s*1;/);
  const pkg = JSON.parse(read('package.json'));
  expect(pkg.dependencies['react-native-purchases']).toMatch(/^\^?11\./);
  expect(pkg.dependencies['react-native-purchases-ui']).toBeUndefined();
});

test('the iPhone share extension opens the app via the extension-safe ObjC selector', () => {
  const swift = read('ios/ShareExt/ShareViewController.swift');
  expect(swift).toContain('openURL:options:completionHandler:');
  expect(swift).not.toContain('as? UIApplication');
  expect(swift).not.toContain('.open(url');
});
