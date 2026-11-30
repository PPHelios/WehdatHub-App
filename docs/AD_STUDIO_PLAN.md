# Ad Studio in the mobile app (phase 5)

Status (2026-11-29): plan, not started. Clipboard library approved, and to be used across the app (§5.1). The web version is merged into the server's local `main` (server PR #276:
`docs/plans/ad-studio.md`, `FEATURE_REGISTRY.md` ADS-01…10). This plan brings the broker and manager parts to the app
with the app's current look and components. The owner's review queue stays web only.

## 1. What comes to the app

| Web (today) | App | Who |
|---|---|---|
| Prepare ad (`/app/units/:code/ad`) | **Prepare ad** screen, opened from the unit screen | Everyone who can see the unit, except data entry |
| Ad photos with the logo (`…/ad/photos/:id`) | Same photos, shared through the phone's share sheet | Same |
| Logo switch on "Send photos to a client" | Same switch in the unit's share message sheet | Same, when the agency has a logo |
| Ads page (`/app/ads`): Compounds, Ad style, Logo | **Ads** screen with the same three tabs | Agency owner and managers only |
| Owner review queue (`/app/owner/compound-ads`) | Stays web only | Platform owner |

Nothing new is invented for the app: same platforms, same choices, same text, same warnings and same rules. The server
builds the text (`domain/adText.js`), so the web and the app can't drift apart.

## 2. Design language (reuse, don't add)

Everything is built from what the app already has. No new visual style, colour or component family.

| Need | Existing piece |
|---|---|
| Screen frame, back, title | Stack screen with `options.title` (like `Library`, `Prices`); `ScrollView` on `colors.bg`, content in `styles.info`-style card (radius 24 top, `spacing.lg` padding) as on `UnitScreen` |
| Platform, language, price, contact choices | `Chips` (single choice, green gradient selection, `animateFilter`) |
| Hooks (several at once) | Row of `Chip` with `selected` (multi-select, same as features on the unit screen) |
| Logo on photos on/off | `BusySwitch` row (same as settings switches) |
| Sections | `SectionCard` (title + subtitle + action) and `Section` (collapsible, as "Flyers" on the unit screen) |
| Text boxes | `Field` (multiline) |
| Buttons | `Button` variants: `primary` for Share, `secondary` for Copy / Download, `quiet` for Cancel |
| Status words | `Pill` (`primary` tone), `UrgencyBadge` tones `ok` / `warn` / `critical` / `neutral` for compound chips |
| Tabs on the Ads screen | `HubTabs` (as `ProjectsHubScreen`) |
| Confirm (back to the WehdatHub text) | `ChoiceSheet` |
| Pickers that need room (photo choice) | `Sheet` |
| Loading / error / empty | `Loading` (`kind="rows"`), `ErrorView`, `EmptyView` from `StateViews` |
| Messages | `toast(text, bad?)` |
| Photo grid | Same tiles as `PhotoGallery` / `SortablePhotos` (selection tick instead of remove) |
| Warnings | The `warnSoft` / `warnInk` colours already used for warnings; marked parts as nested `Text` with `warnSoft` background |
| Spacing, type, radius | `spacing`, `typeScale`, `radius`, `elev()` from `theme.ts`; dark mode through `useTheme()` |
| Words | Arabic (Egyptian colloquial) + English in `i18n.ts`, same wording as the web page so a broker sees the same words on both |

Rules kept from the app: RTL through `direction.ts`, 44 pt touch targets, `accessibilityRole` / labels on every control,
no `Alert.alert` (sheets instead), reduced motion respected (`Sheet` already does).

## 3. Screens

### 3.1 Unit screen: the entry point

A new primary button in the share area, above "Share link":

```
[ 📣 جهّز إعلان ]          ← Button primary, testID unit-prepare-ad
[ Share link ]
[ Send unit to a lead ]
```

Hidden for data entry and for units that aren't active (same rule as the web).

### 3.2 Prepare ad (`PrepareAd` stack screen, `{ code }`)

```
┌ ← إعلان A-1 ───────────────────────────────┐
│ هتنشر فين؟                                   │
│ (فيسبوك) (إنستجرام) (حالة واتساب) (دوبيزل) (بوابات) │  Chips
│ اللغة   (عربي) (إنجليزي) (الاتنين)            │  Chips
│ السعر   (اظهر السعر) (عند التواصل) (المقدم بس)  │  Chips
│ التواصل (رقمي) (لينك واتساب) (رقم الشركة) (من غير رقم) │
│ لوجو الشركة على الصور            [ ●── ]     │  BusySwitch
│ جملة جذب: [استلام فوري] [متشطب] [كاش] …       │  multi Chip, only what the data backs
├─────────────────────────────────────────────┤
│ ⚠️ راجع الأجزاء المعلّمة (مجرد تنبيه)          │  warning card, only when flagged
├─────────────────────────────────────────────┤
│ Posts (Facebook / Instagram / WhatsApp):     │
│   [ نص الإعلان … editable Field ]            │
│ Listings (Dubizzle / portals), per language: │
│   العنوان  [ … ]            [📋 انسخ العنوان] │
│   الوصف    [ … ]            [📋 انسخ الوصف]   │
├─────────────────────────────────────────────┤
│ الصور (أول صورة هي الغلاف، الحد 10)           │
│ [✓img][✓img][ img][ img] …                   │  grid, tap to pick, numbers show order
├─────────────────────────────────────────────┤
│ [ 📤 شارك الصور والنص ]   primary             │
│ [ 📋 انسخ النص ] [ ⬇️ احفظ الصور ]  secondary  │
│ ✏️ عدّل وصف الكمبوند لشركتك   (managers only)   │  link to Ads → compound
└─────────────────────────────────────────────┘
```

Behaviour:
- Choices change → the text reloads from the server (debounced 300 ms, previous text kept on screen while loading).
  The choices are remembered per platform on the phone (`prefs.ts`, key `adPrefs`, same shape as the web cookie).
- The broker edits the text freely. Warnings refresh 800 ms after typing stops (`POST …/ad/check`). Never blocks.
- **Share**: photos and text go through `sharePhotos`, exactly like the unit share today. No automatic copy.
- **Copy**: copies the text, or one title / description on listings.
- **Save photos**: saves the picked photos to the phone's gallery (for Dubizzle and portals, which take uploads).
- "No agency logo yet" and photo-count limits are said plainly, as on the web.
- Offline: the screen shows `ErrorView` with retry (the text needs the server). Already-loaded text can still be copied.

### 3.3 Ads (`Ads` stack screen, managers only)

`HubTabs`: **الكمبوندات · شكل الإعلان · اللوجو**. Reached from More (server nav item `ads`, `app: "Ads"`) and from
Prepare ad.

**Compounds tab**
```
[ 🔍 اسم الكمبوند ]                         Field (search)
(فيها وحدات لينا) (نسختنا) (مفيش وصف) (الكل)  Chips (soft)
┌ ميفيدا · التسعين الجنوبي  · 4 وحدات  [WehdatHub] ┐  Card rows, badge per status
┌ إيستاون · …              · 2 وحدة   [نسختنا]     ┐
┌ هايد بارك …             · 1 وحدة   [WehdatHub حدّث] ┐
└ … infinite list (30 per page)                     ┘
```

**Compound detail (`AdsCompound` stack screen, `{ placeId, name }`)**
```
🔄 WehdatHub حدّث الوصف بعد نسختكم (only when updated)
SectionCard "وصف WehdatHub"   read-only text, [انسخه لنسختنا]
SectionCard "نسختنا"          Fields: short AR, short EN, long AR, long EN, hashtags
                              [احفظ نسختنا]   [ارجع لوصف WehdatHub] (ChoiceSheet)
[👀 شوفه في إعلان A-1]        → Prepare ad for one of our units there
```
Saved with warnings (marked, never blocking), same limits (600 / 1,500, 20 hashtags).

**Ad style tab**
- Ad parts: one row per part with a switch and ▲ / ▼ buttons for the order (the unit's facts are always on).
  ▲/▼ instead of drag: easier with one thumb, works with screen readers.
- Intro, closing line, one-line bio (AR / EN), "About us" for Dubizzle and portals (AR / EN), extra hashtags.
- [احفظ]. After saving, any warnings show under the fields.

**Logo tab**
- Position: `Chips` (فوق شمال / فوق يمين / تحت شمال / تحت يمين / في النص).
- Size: `Chips` (صغير / وسط / كبير). Opacity: `Chips` 30 / 50 / 70 / 85 / 100 % (no slider library in the app).
- A sample photo below updates on every change (`logo-preview`), so the manager sees it before saving.
- No logo yet: `EmptyView` "ضيف لوجو الشركة من الإعدادات" with a button to Settings (logo upload stays where it is).

### 3.4 Unit share sheet: logo switch

`ShareMessageModal` gets one `BusySwitch` row "لوجو الشركة على الصور" when the agency has a logo. On: the photos come
from the branded photo address. The choice is remembered on the phone (`prefs.ts`, `photoLogo`).

## 4. Server work first (`/api/v1`, bearer sessions, no cookies)

The web routes use cookies and CSRF; the app needs JSON twins. They reuse the same services, so no logic is copied.

| Method + path | Does | Reuses |
|---|---|---|
| `GET /units/:code/ad?platform&lang&price&contact&logo&hooks` | `{ text, parts[{lang,title,text}], format, hashtags, options, hooks[{key,ar,en}], warnings[{kind,start,end}], photos[{id,url}], hasLogo, maxPhotos, fit, canEditAgency, compoundPlaceId }` | `AdText.buildAd`, `signalsFor`, `CompoundAds.resolve`, `Warnings.scan` |
| `POST /units/:code/ad/check` `{ text }` | `{ warnings }` | `Warnings.scan` (ad mode) |
| `GET /units/:code/ad/photos/:id?fit&logo=1` | JPEG (bearer) | `Watermark.adPhoto`, same rate limit and fallback |
| `GET /ads/compounds?q&filter&page` | `{ items, page, pages, total, filter }` | `CompoundAds.agencyList` |
| `GET /ads/compounds/:placeId` | `{ library, own, libraryUpdated, sampleUnit }` | `CompoundAds.resolve` |
| `PUT /ads/compounds/:placeId` | save ours → `{ warnings }` / 422 `too_long` / `empty` | `CompoundAds.saveAgency` |
| `DELETE /ads/compounds/:placeId` | back to the WehdatHub text | `CompoundAds.resetAgency` |
| `GET /ads/settings` / `PUT /ads/settings/style` / `PUT /ads/settings/logo` | the agency's `ad_settings`, blocks in order | `AdSettings` |
| `GET /ads/logo-preview?position&size&opacity` | JPEG | same as the web preview |

To keep things simple, the web route file shares its helpers (`contextFor`, `signalsFor`, `allowedPhones`) with the API
by moving them into `services/adPrepare.js`; both call it.

Server rules that apply: managers only on `/ads/*` (404 otherwise), visibility helper on unit reads, `API_CONTRACTS.json`,
`docs/app-parity.json` (`ads.js`, `adsPage.js` get app twins), `tests/parity/web-app-parity.json` (`/units/:code/ad`
→ `api:/units/:code/ad`, `/ads` → `api:/ads/compounds`, …), nav item `ads` gets `app: "Ads"`, usage allowlist
(`lib/usageLog.js` `APP_EVENTS` + `META_KEYS`), `FEATURE_REGISTRY.md` rows.

## 5. App work

| File | Change |
|---|---|
| `packages/shared/src/api.ts` | Typed calls for the table above (`unitAd`, `unitAdCheck`, `adCompounds`, `adCompound`, `saveAdCompound`, `resetAdCompound`, `adSettings`, `saveAdStyle`, `saveAdLogo`) + response types |
| `apps/mobile/src/screens/PrepareAdScreen.tsx` | New screen (3.2) |
| `apps/mobile/src/screens/AdsScreens.tsx` | `AdsScreen` (hub with 3 tabs) and `AdsCompoundScreen` (3.3) |
| `apps/mobile/src/components/AdWarnings.tsx` | The warning card and the marked text (nested `Text`, `warnSoft`) |
| `apps/mobile/src/adText.ts` | Option labels (platform, language, price, contact, blocks, positions) in AR/EN — same words as the web |
| `apps/mobile/src/navigation.tsx` | `PrepareAd`, `Ads`, `AdsCompound` in the stack and `RootStackParams` |
| `apps/mobile/src/navFromServer.ts`, `roleNav.ts` | `Ads` as a More screen for managers |
| `apps/mobile/src/screens/UnitScreen.tsx` | "📣 جهّز إعلان" button |
| `apps/mobile/src/components/ShareMessageModal.tsx` | Logo switch |
| `apps/mobile/src/sharePhotos.ts` | Optional auth header when fetching photos (branded photos need the bearer token); same share code otherwise |
| `apps/mobile/src/prefs.ts` | `adPrefs` per platform, `photoLogo` |
| `apps/mobile/src/usage.ts` | Events `ad_open`, `ad_copy`, `ad_share`, `ad_save_photos`, `ad_settings_save`, `compound_ad_save`, `copy` (names and counts only, never text) |
| `apps/mobile/src/clipboard.ts`, `components/CopyButton.tsx`, `components/Icon.tsx` | Copy helper, button and `copy` icon (§5.1) |
| `apps/mobile/src/i18n.ts` | Strings |

**One new native library: `@react-native-clipboard/clipboard`** (approved by the owner, 2026-11-29). The app has no
clipboard module today; pasting a title and a description into Dubizzle's separate fields needs a real Copy. It needs a
**new store release** (not an OTA update). Saving photos to the gallery uses the already-installed
`@dr.pogodin/react-native-fs` + the share sheet's "Save image" on iOS; no other new library. The same library is used
across the app wherever copying saves the broker a step (§5.1).

### 5.1 Copy across the app (owner, 2026-11-29: "use it whenever we can for better CX")

One helper and one small button, used the same way everywhere:

- `apps/mobile/src/clipboard.ts`: `copy(text, kind)` → copies, light haptic (`haptics.ts`), toast «اتنسخ» / "Copied",
  usage event `copy` with `kind` (never the text). Fails quietly with a toast "النسخ ماشتغلش" if the phone refuses.
- `components/CopyButton.tsx`: 44 pt icon button (new `copy` icon in `Icon.tsx`, same stroke style as the others),
  `accessibilityLabel` «انسخ …», `quiet` look so it never competes with the main button.
- Long-press to copy on short values that are already on screen (no new button needed): same helper.

| Where | Today | With copy |
|---|---|---|
| Prepare ad | — | Copy text; listings: copy title, copy description per language. Share stays the share sheet |
| Unit share message (`UnitScreen` → `ShareMessageModal`) | Photos + text in one share (works well) | Share unchanged. Optional Copy button beside it for the text |
| Client link (`UnitScreen.shareLink`, assistant `useUnitShare`) | Share sheet | Share unchanged. Optional Copy button beside it for the link |
| Phone numbers (`PhoneText`: owner, lead, contacts, assistant cards) | Read only | Long-press copies the number (E.164 kept as shown) |
| Unit code pill (`UnitScreen`), lead ref pill (`LeadScreen`) | Read only | Long-press copies the code |
| Compare link (`MoreScreens` compare URL) | `selectable` text | Copy button next to it |
| Invite message (`InviteScreen`), platform message (`MoreScreens`) | `selectable` text | Copy button |
| Payment details (`MoreScreens` plan: InstaPay, bank account, payment reference) | `StatRow` read only | Copy button on each row (wrong digits when paying are costly) |
| Assistant answer (`AssistantCards`) | `selectable` + Share | Copy button beside Share |
| Support email (`InsightsScreens`) | `selectable` | Copy button |

`selectable` stays where it is (it costs nothing); the button is the obvious way, long-press the quick one. Usage
`copy` kinds: `ad_text`, `ad_title`, `ad_description`, `share_text`, `client_link`, `phone`, `unit_code`, `lead_ref`,
`compare_link`, `invite`, `payment`, `assistant`, `support_email` — so the owner board can show which copies are used.

## 6. Steps (each one shippable, tests green before the next)

1. **Server API** (server repo, new branch from `main`): the endpoints in §4, `services/adPrepare.js`, tests in
   `tests/api/ads.test.js` (roles, same text as the web, warnings, photos with a logo, managers-only, nothing private),
   parity and contract files.
2. **Shared client**: `api.ts` calls + types; vitest for the request shapes.
3. **Prepare ad screen + unit button + share/copy/save**, with the clipboard library. Jest tests: choices remembered,
   hooks only from the server's list, listing shape shows title + description per language, warnings render marked
   parts, Share uses the share sheet without copying, data entry has no button.
4. **Logo switch in the share sheet.**
5. **Ads screen**: Compounds (list + detail), Ad style, Logo, from More for managers only. Jest tests per tab.
6. **Copy across the app** (§5.1): `clipboard.ts`, `CopyButton`, `copy` icon, the places in the table. Jest tests:
   each place copies the right value, toast shown, usage `copy` sent with its kind and no text; long-press on phone and
   code; unit share and client link still open the share sheet unchanged. Server: `copy` in `APP_EVENTS`, `kind` already in `META_KEYS`.
7. **Store release** (Android AAB via the Release Android workflow; iOS build) because of the clipboard module.
   Until the new build is installed, the app must not crash on older builds receiving a JS update: `clipboard.ts` checks
   the native module exists and falls back to the share sheet.

## 7. Checks across the board

- **Security**: same server rules as the web — unit visibility, agency scoping, managers only on settings, private
  values never in the text, warnings on anything that looks private, rate limits on photos. Branded photos need the
  bearer token; no public photo address is created.
- **Performance**: text is built on the server in a few ms; photos are processed one at a time (about 80 ms each,
  measured on the web) and downloaded serially before sharing, as the free-tier rule says. The list pages are 30 rows.
- **Cost**: no AI, no new storage (photos are made in memory and not saved).
- **Offline / bad network**: retry views; the typed text is kept on the screen if a reload fails.
- **Analytics**: the owner board's Adoption row "Ads copied or shared" counts web only today; it will also count the
  app events (`channel = 'app'`) in step 1.
- **Accessibility / RTL**: labels on every chip and button, ▲/▼ for order, nested-text marks are read as plain text by
  screen readers with a "warning" hint on the card.

## 8. Not in this phase

Owner review queue in the app; dragging photos to reorder (the first picked photo is the cover, picked order is the
order); scheduling posts; posting straight to Facebook/Instagram (needs their business APIs and agency accounts).
