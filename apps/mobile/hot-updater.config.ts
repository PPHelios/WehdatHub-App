// Quick app fixes: how the "Quick app fix" workflow builds, signs and uploads one. See docs/OTA_RELEASE.md.
import { s3Storage } from '@hot-updater/aws';
import { reactNativeCli } from '@hot-updater/react-native/adapter';
import { standaloneRepository } from '@hot-updater/standalone';
import { defineConfig, secret } from 'hot-updater';

declare const process: { env: Record<string, string | undefined> };

const token = secret('APP_FIXES_TOKEN');

export default defineConfig({
  build: reactNativeCli({ enableHermes: true }),
  storage: s3Storage({
    region: 'auto',
    endpoint: process.env.R2_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: secret('R2_ACCESS_KEY_ID'), secretAccessKey: secret('R2_SECRET_ACCESS_KEY') },
    bucketName: process.env.R2_BUCKET ?? '',
    basePath: 'app-fixes',
  }),
  database: standaloneRepository({
    baseUrl: `${process.env.APP_FIXES_SERVER ?? 'https://wehdathub.com'}/app-fixes/admin`,
    commonHeaders: { Authorization: async () => `Bearer ${await token()}` },
  }),
  updateStrategy: 'appVersion',
  signing: secret('HOT_UPDATER_BUNDLE_SIGNING_KEY'),
});
