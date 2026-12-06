# MATRIX2 Android launch readiness

Current device/build status is in [the November 4 report](OVERNIGHT_REPORT_2026-11-04.md) and [the code-8 location-fix report](WIFI_LOCATION_FIX_2026-11-04.md). Code-8 Preview is installed and its production AAB is inspected but not uploaded. The earlier build and schedule entries below are historical preparation notes.

Target public launch: November 17, 2026. Overnight work began October 28, 2026 at 05:06 UTC (00:06 America/Chicago), with a maximum six-hour window.

## Live service status

- Supabase project: `lbnnepurdgjhkozjjpzr` (`matrix2`, organization `hussain45`). **Schema is deployed and live verification passed.** Eight migrations are recorded remotely. The initial empty public schema was repaired without changing the two original accounts. The app's actual upload code successfully retried a synthetic 450-packet ride and verified summaries, idempotency, user isolation, and account deletion. Temporary QA accounts and their rides were removed afterward. Evidence: `artifacts/live-cloud-verification.json`.
- Expo account and project: `@taqih/scooter-app`, ID `cf020a44-aafa-4a5f-8824-e55062eb3f3e`. Terminal login verified as `taqih`.
- Google Play: the owner later reported account verification complete; current Console status has not been independently inspected. No production release has been submitted.

## Scope and data preservation

Baseline Git commit: `be654b0`. Existing local and cloud records must be preserved. Unknown-owner legacy local records are retained and hidden from signed-in history; ownership is assigned only when the existing upload queue identifies the owner. Account deletion is an explicit user action, never a migration side effect.

Local production build work happens under `.local/android-build`; isolated Preview work uses `.local/ap` to stay within Windows native-build path limits. Both preserve the existing native `android` directory. Signing material is under `.local/android-signing`; it and `credentials.json` are excluded from Git and source archives. EAS receives signing credentials separately for the authorized cloud builds. Back up the key and password securely before using this upload key for Play releases. Do not email or commit them.

## Completed build files

Use `artifacts/MATRIX2-Preview-1.0.0-telemetry-fix.apk` for direct installation alongside the existing app. It includes the bike-routing/map-focus update and the November 3 nullable-motor telemetry parser repair, and passed inspection and an on-phone BLE check. The latest status-wording refinement is still source-only. `artifacts/MATRIX2-1.0.0-bike-routes.aab` is an inspected production-package baseline; **rebuild it after an approved HTTPS privacy-policy URL is configured and the Maps authorization issue is fixed before Play submission**. The existing artifacts are version `1.0.0`, code `3`, target Android API `36`, signed with the upload key. The AAB passed bundletool validation. Earlier artifacts in the folder are retained for traceability; the original EAS bundle does not include the later map or telemetry updates.

See `BIKE_ROUTING_UPDATE.md` for the updated files' hashes and focused test results; `OVERNIGHT_REPORT.md` retains the original preparation results and remaining launch gates. Neither updated file has been installed on a phone or publicly published by this work.

## Reproducible checks

```powershell
npm run typecheck
npm test -- --runInBand --watch=false --silent
npm run test:databases
npm run test:account-page
npm run test:deletion-page
node --test scripts/release-config.test.cjs
npx expo-doctor
```

Database tests execute actual SQLite code and the cloud migrations on local PostgreSQL (PGlite). Local tests do not establish live Supabase health, email delivery, or device behavior.

For archive verification on this workstation, run `python scripts/verify-android-artifacts.py artifacts/MATRIX2-1.0.0-bike-routes.aab` and repeat with `artifacts/MATRIX2-Preview-1.0.0-bike-routes.apk`. The script uses Android SDK build-tools 36.0.0 and `.local/bundletool-all-1.18.3.jar`, downloaded from [Google's bundletool release](https://github.com/google/bundletool/releases/tag/1.18.3). Keep the tool available when reproducing the AAB check on a fresh machine.

```powershell
npm run android:prepare-local
npm run android:bundle-local
npm run android:apk-local
npm run android:preview-prepare
npm run android:preview-apk
```

Android SDK and Android Studio JBR paths in the local helper scripts match this workstation. Output files and logs go under `artifacts/`. Local signing uses the generated upload key, not the Android debug key. EAS profiles use the same gitignored local credentials; public client environment values are configured separately in Expo. Never put a Supabase service-role key in `EXPO_PUBLIC_*`. Preview has a separate package, `com.taqih.scooterapp.preview`, and OAuth scheme, `matrix2-preview`, so it can coexist with the current app and its data. The Supabase redirect allowlist includes that callback while preserving both existing callbacks.

## Required manual/device validation

| Area | Check | Pass criterion |
|---|---|---|
| Account | Signup, confirmation, resend, Google login, password reset, restart, logout | Real emails arrive; callbacks return correctly; no stuck session |
| Privacy | Two separate accounts on one phone and two phones | No cross-account profile, history, telemetry, or diagnostic access |
| Bluetooth | Deny permission, Bluetooth off/on, out of range, ESP32 reboot | Clear status; reconnect works; old readings do not reappear as live |
| Recording | Start/end, automatic start, idle end, low storage | Saved packet counts match; failures are visible; old data remains |
| Offline | Record offline, kill/restart app, restore internet, retry twice | Ride is recovered once; exact packet counts; no duplicate rides |
| Maps | Allow/deny location, no GPS fix, search, route, network failure | No crash; stale/fallback status clear; correct map and route |
| Interruptions | Lock screen, app background/foreground, incoming call | Document actual recording behavior; v1 requires foreground operation |
| Motor control | Firmware-approved bench procedure with owner present | Commands are deliberate; stale or refused acknowledgements never show success |
| Deletion | Dedicated disposable account, including offline failure | Cloud identity and dependent records removed; only its local rides cleared |
| Release | Fresh install of exact signed build, update over matching signature | Startup, icons, navigation, permissions and login work without Metro |

Never uninstall the user's existing app merely to bypass a signing mismatch; that would remove local rides. A separately identified preview app can be used if needed.

## Owner actions before store submission

1. Complete Play identity/contact/device verification. Recruit at least 12 testers and start the required closed test immediately once eligible; new personal accounts require 14 continuous opted-in days before requesting production access. Use the production AAB in Play Console; the separate Preview APK is for direct morning tests.
2. Confirm operator name and support contact; approve and host a public privacy policy and account-deletion request page. No new public website is to be published during this run.
3. Configure production SMTP and test real email delivery; the default Supabase sender is unsuitable for unrestricted public signup.
4. Restrict the Android Maps API key to the appropriate package/fingerprint pairs. Production: `com.taqih.scooterapp`. Direct Preview testing: `com.taqih.scooterapp.preview`. The upload key is used for directly installed builds; Google Play App Signing uses a different app-signing fingerprint after enrollment. See `SIGNING.md`.
5. Confirm final icon, screenshots, listing text, content rating, Data safety answers and hardware review instructions.
6. Perform real scooter/phone testing. A signed bundle and passing software tests are not a road-test sign-off.

## Remaining three-week schedule

The dates below were the original October 28 plan. For the current November 3 status and owner inputs, use `PLAY_CONSOLE_PACKET.md`.

| Date | Milestone |
|---|---|
| Oct 28–30 | Backend/software preparation is done. Owner completes Play verification, recruits 12 testers, tests the Preview on hardware, approves/hosts policy and deletion URLs, and starts the closed test as soon as app setup permits. Verify real confirmation/reset email and Maps. |
| Oct 31–Nov 2 | Run BLE/firmware, permissions, recording, offline/restart and account-isolation checks across available Android devices. Fix critical failures; update the closed-test build when needed. |
| Nov 3–5 | Verify account deletion and recovery, Google callbacks, long rides and foreground/background behavior. Freeze features. Log tester feedback and fixes while all 12 remain opted in. |
| Nov 6–9 | Regression on the exact signed candidate; check Play pre-launch report; finish real screenshots, hardware review video, listing, Data safety and content rating. |
| Nov 11–13 | If the 12th tester joined Oct 28–30, their 14-day window finishes Nov 11–13 at the corresponding time. Apply for production access immediately when Play marks the requirement complete. |
| Nov 13–16 | Once production access is approved, submit the verified production build for app review and address feedback. These are desired dates, not guaranteed review turnaround. |
| Nov 17 | Target public release only after access and app-review approvals and successful device tests. Otherwise keep the closed test running and communicate the revised date. |

The tester clock starts when the required testers opt into the actual Play closed test. Direct APK installation and internal testing do not replace it. If the 12th continuous tester only joins November 3, the 14-day period itself reaches November 17 before allowing time for approvals. Android is the current launch scope; Apple enrollment, iOS signing and real iPhone testing have not been completed.

References: [Google testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465), [account deletion](https://support.google.com/googleplay/android-developer/answer/13327111), [target API](https://support.google.com/googleplay/android-developer/answer/11926878), [Supabase migrations](https://supabase.com/docs/guides/local-development/database-migrations).
