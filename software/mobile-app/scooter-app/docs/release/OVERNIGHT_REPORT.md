# MATRIX2 overnight Android launch preparation

Prepared October 28, 2026, America/Chicago. Target public launch: November 17, 2026. This report covers the authorized overnight software and backend preparation; public store release still depends on the owner actions and device checks below.

**Subsequent map update:** use the APK/AAB named `*-bike-routes` in [BIKE_ROUTING_UPDATE.md](BIKE_ROUTING_UPDATE.md) for the latest bike-routing and camera changes. Their packaging was verified November 2. The original files and hashes below are retained as the overnight baseline.

## Current progress

**The Supabase database is now deployed and working.** At the start, authentication existed but the app's public tables were missing. Eight migrations are now applied to the configured `matrix2` project (`lbnnepurdgjhkozjjpzr`). The app's actual sync code uploaded and resumed a synthetic 450-packet ride against the live service, then read the completed summary. Repeating the upload produced no duplicate packets. Separate-user and anonymous-access checks passed.

Both original cloud accounts were preserved. Live verification created two temporary QA accounts, tested only synthetic rides belonging to them, and removed those accounts and their dependent rows afterward. Account count was two before and two after. Existing local data was retained; records without proven ownership remain stored and are hidden from signed-in history rather than assigned to someone arbitrarily.

Expo CLI is signed in as `taqih`. Supabase CLI login is complete. The browser code supplied by the owner was used to finish that login. A ChatGPT Supabase connector is not needed for the completed CLI work. Google Play verification remains pending per the owner's update; no identity document was submitted on the owner's behalf and no store release was submitted.

## Delivered files

| Purpose | Final file | Result |
|---|---|---|
| Morning direct testing | [`MATRIX2-Preview-1.0.0.apk`](../../artifacts/MATRIX2-Preview-1.0.0.apk) | Signed APK; separate `com.taqih.scooterapp.preview` package; can coexist with the existing app |
| Play testing/store candidate | [`MATRIX2-1.0.0-eas-3.aab`](../../artifacts/MATRIX2-1.0.0-eas-3.aab) | Signed production bundle, `com.taqih.scooterapp`; EAS build finished successfully |
| Device procedure | [`MORNING_TEST_PLAN.md`](MORNING_TEST_PLAN.md) | Preserve current installation; test actual hardware with owner present |
| Three-week schedule | [`ANDROID_LAUNCH.md`](ANDROID_LAUNCH.md) | Dates, required tests, pass criteria and approval dependencies |
| Listing/privacy/Data safety drafts | [`STORE_PREPARATION.md`](STORE_PREPARATION.md) | Local drafts requiring operator identity, support contact and review |
| Signing handover | [`SIGNING.md`](SIGNING.md) | Certificate fingerprints, key locations and version rules |
| Web account-deletion source | [`sites/matrix2-launch-support`](../../sites/matrix2-launch-support/README.md) | Local source and tests; not hosted publicly |

Both final builds use version `1.0.0`, Android version code `3` and target SDK `36`. The production EAS build is [31a4e64a-8b6f-45e5-bfad-2c1d73be7832](https://expo.dev/accounts/taqih/projects/scooter-app/builds/31a4e64a-8b6f-45e5-bfad-2c1d73be7832). The source/app changes were committed as `32ca5a4`, following baseline `be654b0`. Subsequent documentation and verification-helper changes do not change the bundled app code. No Git remote is configured; nothing was pushed to an invented remote.

SHA-256 checksums:

```text
a98622d183f3baa3250c72ce384ef725733531a446081cdbde17bfd408ec6a8d  MATRIX2-1.0.0-eas-3.aab
fca15520e24fa29bebb50631397b5acc5f16dabd644dc310fb8c52b0fe4f4999  MATRIX2-Preview-1.0.0.apk
```

Earlier APK/AAB files remain in `artifacts/` for traceability. Select the two named final files above. In particular, the earlier EAS code-2 APK uses the production package and is not the isolated Preview intended for morning testing.

## Changes made

- Deployed profiles, rides, raw telemetry, location fields, completed-ride summaries, owner policies and supporting indexes. Nullable/stale motor readings and invalid coordinates are handled consistently with the app.
- Added a restricted self-deletion database function and in-app account deletion with typed DELETE, final confirmation, connected/active-ride blocking, and owner-specific local cleanup. The migration itself does not delete accounts.
- Scoped local history and Diagnostics by account. Account changes reset ride context, and cancelled/account-switched uploads cannot mark another owner's data as synced.
- Made local ride recording and queue writes transactional. Interrupted rides are recovered, partial cloud uploads remain hidden from completed history, retries are idempotent, and completion needs a server acknowledgement before local data is marked synced.
- Made storage failures visible while retaining previously saved readings. Distance calculation ignores receipt gaps and device uptime resets. Diagnostics uses a virtualized list without deleting saved samples.
- Added a bounded cloud-request timeout with cancellation support, app storage-initialization retry, and focused regression coverage.
- Added MATRIX2 launcher/splash artwork based on the existing licensed scooter icon, SDK-compatible dependencies, minimal Android permissions and disabled Android device backup of local ride storage.
- Added the isolated Preview build and its authentication callback to Supabase, preserving existing callbacks. Kept email confirmation and the existing password policy enabled. Undeclared remote authentication settings were preserved.
- Prepared local Android build helpers, signing configuration, EAS environment/build configuration, release checks, launch documentation and the web deletion resource.

## Verification results

| Check | Result and scope |
|---|---|
| TypeScript | Passed, no type errors |
| Jest | 254 tests passed across 28 suites |
| SQLite/PostgreSQL | 6 tests passed: 5 against actual SQLite app code plus all migrations/RLS/summaries/deletion on PGlite PostgreSQL |
| Release configuration | 1 test passed: isolated Preview, production bundle profile, permissions |
| Account webpages | 10 DOM tests passed: 6 existing confirmation/reset checks and 4 new web-deletion checks |
| Expo Doctor | 18/18 checks passed |
| Live Supabase | 10 checks passed, including real app upload/retry, ownership, anonymous denial and disposable-account deletion; [evidence](../../artifacts/live-cloud-verification.json) |
| Migration state | Local and remote migration history match; final dry run reported up to date |
| Final production AAB | EAS FINISHED; bundletool validation passed; JAR signature verified; actual archive manifest inspected |
| Final Preview APK | Local release build succeeded; APK v2 signature verified; 16 KB ZIP alignment passed; actual binary manifest inspected |
| Native libraries | 76 libraries inspected in each final artifact; all arm64-v8a and x86_64 load segments meet 16 KB alignment. The smaller alignments in some 32-bit libraries are recorded separately. |
| Release manifest | Correct package/version/schemes; target SDK 36; backup disabled; not debuggable; blocked extra permissions absent |
| Archive scan | No administrative Supabase key or private signing file detected in the final app archives |
| Web visual check | Desktop deletion page reviewed. Mobile viewport QA remains outstanding. Browser control was stopped with Escape and no further browser automation was attempted. |

Inspection details are in `artifacts/MATRIX2-1.0.0-eas-3-inspection.json` and `artifacts/MATRIX2-Preview-1.0.0-inspection.json`. Build logs are also retained under `artifacts/`. Validation inspected the supplied archives directly, not a stale generated manifest from another build.

No phone app was installed, uninstalled or reset. No scooter command or real ride was performed. No new public website or app was published. No paid service or upgrade was purchased. The existing hosted email-confirmation/reset page was left unchanged.

## Known limits and follow-up

Real signup email delivery, confirmation/reset callbacks on a phone, Google OAuth on the signed Preview, Maps authorization, BLE permissions/reconnection, actual firmware telemetry, long rides, battery use and screen-lock behavior still need the morning test. Administratively confirmed QA accounts prove authentication and database behavior; they do not prove inbox delivery. V1 recording requires the app to remain in the foreground; it must not be advertised as background recording.

The final dependency audit reports 25 low and one high finding, with no critical or moderate findings. The high finding is transitive `image-size@1.2.1` in the Metro build toolchain (malformed image parser denial of service). Safe dependency fixes were applied; an incompatible major parser replacement or forced Expo downgrade was not imposed. Track the compatible Expo/Metro fix. This is not a clean audit result.

Supabase's remaining advisor warnings are the intentional authenticated SECURITY DEFINER self-deletion endpoint and disabled leaked-password checking. The deletion endpoint has no user-ID argument, uses the caller's identity, rejects anonymous callers and was tested for isolation/cascades. Leaked-password checking requires an eligible paid plan; no upgrade was purchased. Do not remove the endpoint's authenticated grant solely to silence the advisor, as that would break account deletion.

The signing key/password remain in gitignored local files documented in `SIGNING.md`. The owner must make an encrypted backup. Preview Maps restrictions need its distinct package plus the upload certificate. Google Play-installed builds need the eventual Play App Signing certificate. No Play service-account credential was created.

The support page and privacy policy require approved HTTPS hosting before submission. Google-only users currently need to set a password through the app's recovery flow to use the password-based web deletion page; verify that path and email delivery, or add a tested Google web login before public rollout. No production crash-reporting/alerting service or automatic data-retention job was added. Existing data is preserved.

## What the owner needs to do next

1. **Complete Google Play verification and recruit at least 12 closed testers now.** Finish app setup, then distribute the production AAB through the Play closed-testing track. Testers need to opt in and remain opted in continuously; installing the Preview APK does not start this clock. [Google's requirement](https://support.google.com/googleplay/android-developer/answer/14151465)
2. **Run the morning phone/scooter procedure.** Keep the old app installed and use the isolated Preview first. Confirm actual Google login, Bluetooth, recording/recovery and Maps before widening testing.
3. **Verify or configure production SMTP and receive real confirmation/reset emails.** Supply the approved sending identity/provider if it is not already configured. No provider account or purchase was created. Supabase's built-in sender is restricted and intended for testing, so unrestricted signup needs a suitable sender. [Supabase SMTP guidance](https://supabase.com/docs/guides/auth/auth-smtp)
4. **Approve the operator name and public support contact, then authorize policy/deletion-page hosting.** Review the local privacy/Data safety drafts and complete the corresponding Play forms truthfully. Review the deletion page on mobile.
5. **Configure Maps restrictions and back up signing credentials.** Use the package/certificate pairs in `SIGNING.md`; verify both direct Preview installs and the Play-signed production app.
6. **Capture genuine signed-app screenshots and a hardware review video**, provide a dedicated review account, and complete content rating, audience, countries and listing details. Use disposable accounts for deletion tests.

The November 17 target has a tight external approval dependency. If 12 testers are continuously opted in by October 28-30, the minimum test window finishes November 11-13, after which production-access and app-review approvals still have to happen. No review turnaround or public launch date is guaranteed. The schedule in `ANDROID_LAUNCH.md` is arranged around that critical path.

Android is the prepared launch scope. Apple enrollment, iOS signing and real iPhone validation remain separate work; no Apple purchase or enrollment was initiated overnight.
