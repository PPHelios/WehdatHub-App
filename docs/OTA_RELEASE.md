# Quick app fixes

A small bug fix reaches phones without a store update. Everything is off until the platform owner opens it on their page.

**Only bug fixes.** New features, new permissions and anything in `android`, `ios`, a library or `packages/contact-picker` go through the store. The workflow refuses them.

## How it reaches a phone
1. The app asks the server if this phone may look (owner page, App tracking, Agencies, "Quick app fixes": off, only these phones, everyone). While it is off, the app stops here.
2. It downloads the fix quietly. The phone checks the signature with the key built into the app and refuses anything else.
3. The fix opens the next time the app is started. An **urgent** one also opens when the person comes back to the app, but only on a page with nothing typed, no sheet open and nothing being saved.
4. If the fix crashes before the first page shows, the phone goes back by itself to the version before it.

The version line in More then ends with the fix, like `1.0.22 (46) · v7`. Error reports carry it too.

## Set up once (the owner)
1. **Make the signing key** on your own computer (Git Bash on Windows, Terminal on a Mac):
   `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -out app-fix-key.pem`
2. **Keep a copy offline** (a USB stick or a password manager). Never send it in a chat or an email. It is not the Play upload key.
3. **Make the upload password:** `openssl rand -hex 24`
4. In this repository on GitHub, Settings, Secrets and variables, Actions, add:

   | Secret | Value |
   |---|---|
   | `HOT_UPDATER_BUNDLE_SIGNING_KEY` | everything inside `app-fix-key.pem` |
   | `APP_FIXES_TOKEN` | the password from step 3 |
   | `R2_ENDPOINT` | `https://<Cloudflare account id>.r2.cloudflarestorage.com` |
   | `R2_BUCKET` | the bucket the server uses |
   | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | a Cloudflare R2 token that can read and write that bucket only |

5. In the server settings (Coolify) add `APP_FIXES_TOKEN` with the same password.
6. **Release the app through the store once.** Only versions released after step 4 can take fixes. "Release Android" builds the key in and adds a tag such as `android-v1.0.22`. iPhone gets the same when its release workflow exists (it needs the Apple account); it must run `scripts/stamp-version.sh` and `scripts/app-fix-tag.sh` the same way.

**If the key is lost or stolen:** no fix can teach phones a new key. Delete the secret, turn the switch off, make a new key and release through the store.

## Send a fix
1. Start a branch from the release's tag, not from main: `git switch -c fix/<what> android-v1.0.22`. Fix the bug there, and bring the same fix to main.
2. GitHub, Actions, **Quick app fix**, Run workflow on that branch: `publish`, the version, the share of phones, and what it fixes.
3. First time, or a risky fix: switch on "Only these phones", publish with share 100, and check on them.
4. For everyone: change the share to 10, set the switch to everyone, wait a day and watch the error reports, then 50, then 100 (action `change share`, with the fix's name such as `v7`).

## Stop a bad fix
Run **Quick app fix** with `stop` and its name. Phones that have it go back at the start after their next look. Leave the switch on while they do: when it is off, phones ask nothing, so they keep what they have.

A crash after the first page has shown does not undo the fix by itself. Stop it, or publish a newer one.

## Before opening it to everyone, on real phones
Normal fix; a fix that crashes on opening; a fix signed with another key; no connection during the download; an urgent fix with a form half filled; a stopped fix; a store update over a fix.

## How it is built
Hot Updater 1.2.11: `apps/mobile/hot-updater.config.ts`, `src/hotUpdater.ts`, `src/appFixes.ts`, `src/components/CrashGuard.tsx`. Its server part runs inside our server (`services/appFixes.js`) with tables `ota_*`; files are in R2 under `app-fixes/`. Update all of its packages together, in both repositories, and check if the server's tables need a migration.
