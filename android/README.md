# Winkle Study Android companion

Android 12+ (min SDK 31), target SDK 36. Java/platform APIs only; no third-party runtime dependencies.

## Build

Open this directory in Android Studio, or set JAVA_HOME to JDK 21+ and ANDROID_HOME to an SDK containing Android 36, then run:

```sh
./gradlew assembleDebug lintDebug
./gradlew assembleDebugAndroidTest
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w app.winkle.study.test/app.winkle.study.WidgetTests
```

The instrumentation runner checks Android Keystore encryption, races with replacement keys, weekly/goal rendering, rollover and revocation. Run under both `adb shell cmd uimode night yes` and `no`. It writes a widget screenshot into the debug application's private files directory. It uses synthetic data and removes it afterwards. Tests do not ship in the release APK.

## Release

Create ignored `signing.properties` containing `storeFile`, `storePassword`, `keyAlias`, and `keyPassword`. Never commit signing keys or credentials. Run `./gradlew assembleRelease`, verify with Android SDK `apksigner verify`, and copy `app/build/outputs/apk/release/app-release.apk` to `../public/downloads/winkle-study.apk` before building the website. Increment versionCode and versionName for upgrades.

Cloud release: `.github/workflows/android-release.yml` runs on pushes to non-main branches that touch `android/app/**` (or manually), builds with the signing key from the GitHub Actions secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_STORE_PASSWORD` (optional `ANDROID_KEY_ALIAS`, default: the keystore's key entry; optional `ANDROID_KEY_PASSWORD`, default: the store password), verifies the certificate SHA-256 below, and commits the APK and `.sha256` to that branch.

The initial signing key is stored outside this repository under the owner's `.android/winkle-signing` directory. Keep a private backup: future APK upgrades require the same key.

Certificate SHA-256: `8060c5b5c16b1fed4cf267b6e36cf85b98172f968faf72637481b1da337a9649`.

## Data and behavior

- Pair on the authenticated website at /widget. The server retains only a SHA-256 hash of a random 256-bit read-only key in a durable, independent widget namespace. Rotation invalidates the previous key; revocation is checked before and after Notion synchronization.
- The app encrypts its key with an Android Keystore AES-GCM key. Backup and device transfer exclude private settings. It sends Bearer credentials only to the fixed HTTPS production origin, without redirects, and never logs them.
- The summary contains only the current Tokyo Monday–Sunday period, today's and weekly total minutes, valid weekly target, sync time and stale status. The widget shows only today's and this week's time. It does not expose record text, subjects, Notion URLs or credentials.
- The widget refreshes through a periodic JobScheduler job (about every 15 minutes) plus AppWidgetProvider updates. OS battery/network policies may delay refresh. Manual refresh replaces any pending one-off job, runs as an expedited job when quota allows, shows SYNCING, and asks the server for a fresh Notion read (`?refresh=1`, falling back to cache inside the 30-second limit). Cached data is labelled with its original timestamp; previous-week totals are hidden after rollover. Server revocation clears local data on the next successful connection; offline devices may retain their last display until then.
- Widgets and adaptive icons have black/white day/night resources. The monochrome adaptive layer lets launchers apply their themed icon palette. Chrome home-screen shortcuts cannot guarantee the same themed behavior; use this installed app's launcher icon.
- Website URL is fixed to https://winkle-study.vercel.app in StudyWidget.java. Change it deliberately if hosting moves.

## 1.1.0

Minimal English widget: THIS WEEK, 12h 40m, / 15h and progress. Errors appear only when needed. The 2×2 target now uses a 96dp minimum with responsive compact rendering below 140dp; very small widgets hide the header/refresh button and still open the website on tap. Existing launcher placements may need removal and re-addition after upgrading. The APK uses the same signing identity and retains pairing on upgrade.

## 1.2.0

The existing launcher activity now routes MAIN/LAUNCHER intents to the fixed study URL in the browser, then finishes. A static long-press shortcut opens widget settings with an explicit SETUP action. Explicit activity intents from unpaired widgets continue to show setup. The dedicated monochrome drawable has a transparent background and an opaque book silhouette; launcher coloring remains under OS control. Pairing storage and package/signing identity are unchanged.

## 1.5.0

Black/white widget with only TODAY and WEEK. Numerals use the bundled Doto dot-matrix font (SIL OFL 1.1, `app/src/main/assets/Doto-OFL.txt`; static wght 800 / ROND 100 instance, Latin subset). RemoteViews cannot load app fonts, so numerals are drawn as small ALPHA_8 bitmaps and tinted by the day/night `ink` color. The weekly goal and progress bar are removed. Refresh: 15-minute periodic job, expedited manual refresh with a forced server read. Package, signing and pairing storage are unchanged.

## 2.0.0

The app is now the study site itself, not a launcher for a browser/PWA. MainActivity hosts the site in a full-screen WebView (no URL bar, black/white system bars following day/night, splash held until the first page frame, back navigation inside the page history, offline screen with retry). Links to other sites and the APK download open in the browser.

Sign-in: Google blocks OAuth inside WebViews, so any navigation to `/api/auth/signin` or `accounts.google.com` opens `/app/sign-in?challenge=…` in a Custom Tab. The app keeps a random verifier (SHA-256 → challenge). After Google sign-in the page redirects to `winkle-study://auth?code=…`; the code is a 5-minute NextAuth-encrypted token (separate salt, so it is never a valid session) bound to the challenge. The app POSTs code + verifier to `/api/app/session`, receives a normal NextAuth session cookie and sets it in the WebView. When the widget is not yet paired, the same call issues a widget key, so the widget connects without copying a key. Manual key entry remains in SetupActivity (launcher long-press → ウィジェット設定). The web PWA manifest was removed.
