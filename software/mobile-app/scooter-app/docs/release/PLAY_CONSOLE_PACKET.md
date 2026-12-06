# MATRIX2 Play Console preparation — November 3, 2026

For the latest artifacts and device results, see [the code-8 candidate](WIFI_LOCATION_FIX_2026-11-04.md) and [the November 4 device report](OVERNIGHT_REPORT_2026-11-04.md). They supersede the code-3 artifact and unfinished device-test notes below.

This packet is local preparation. The owner later reported Play account verification complete; Console status has not been independently inspected. The MATRIX2 support pages are now published; no Play release has been submitted. The older status and owner-input entries below are historical.

## Ready now

- Android production package: `com.taqih.scooterapp`. Signed version 1.0.0, code 3, target API 36 AAB exists at `artifacts/MATRIX2-1.0.0-bike-routes.aab`. Its build predates the new in-app privacy link, so it is **not the final store submission build**.
- Separate direct-install test APK: `artifacts/MATRIX2-Preview-1.0.0-telemetry-fix.apk` (`com.taqih.scooterapp.preview`). It coexists with the old app. The November 3 phone check confirmed Google sign-in, BLE connection, nullable-motor packet parsing, and disconnect/reconnect behavior. See `docs/release/DEVICE_TEST_2026-11-03.md`.
- Play feature graphic: `assets/play-feature-graphic.png`, 1024 × 500 RGB PNG. It is a brand graphic, not a phone screenshot.
- Store copy, hardware-review explanation and Data safety worksheet: `docs/release/STORE_PREPARATION.md`.
- Local privacy-policy page: `sites/matrix2-launch-support/privacy.html`, using the owner-approved Actable Development Solutions name and Social@actable.org contact. The proposed host is `actable.org`; hosting path and publication are still pending.
- Supabase schema: eight deployed migrations; live account/ride/isolation/deletion checks passed again November 3. Evidence: `artifacts/live-cloud-verification.json`.

## Owner inputs needed

1. Finish Play identity, contact and device verification in the account owner's own session. Keep identity documents, passwords and one-time codes private. Send the resulting **status text or a redacted screenshot**, plus whether the Console allows app setup and closed testing.
2. Review the local privacy policy and confirm how to publish the privacy and deletion pages under `actable.org`. The public operator name and support email are approved; the exact HTTPS paths are still needed for Play Console and the app build.
3. Say whether you already have a production email provider and verified sending domain for Supabase Auth. If yes, identify the provider/domain (not a password). If no, choose one and complete its account/domain verification. We can configure and test Supabase SMTP once credentials are entered privately.
4. Connect the Android phone by USB, unlock it, enable USB debugging and accept the computer prompt. Keep the ESP32/scooter available for a stationary bench check with you present. We will install only the separate Preview package unless you direct otherwise.
5. Recruit **at least 12 people with Google accounts** for the actual Play closed test. You can provide a consented list of tester emails for a private tester list, or add them in Console yourself. They must follow the closed-test opt-in link and remain opted in for 14 continuous days. Direct APK and internal-test users do not count.
6. Confirm the final app name, distribution countries, age audience, category, content rating answers and any third-party data processing needed for the Data safety form. Supply genuine screenshots from the signed app after phone testing. A hardware demo and dedicated disposable review login should be prepared for Play reviewers.

## What can proceed without verification

- Finish app and backend checks; fix software defects; run live disposable-account tests without touching existing accounts.
- Prepare store copy, policy/deletion pages, feature graphic, review instructions and release build locally.
- Test the signed Preview APK with the phone and scooter, including permissions, BLE, ride sync, offline recovery, bike route framing and Google Maps handoff. Actual hardware results are still pending.

## Gates before closed-test upload

- Public HTTPS privacy and account-deletion URLs approved and available; policy URL configured as `EXPO_PUBLIC_PRIVACY_POLICY_URL` in the final build. Confirm the link works on sign-in and Account screens.
- Production SMTP sends confirmation and reset emails to real addresses.
- Final build produced after policy configuration, archive-checked and installed on a phone. If code 3 has been uploaded to Play, increase the version code for the next upload.
- Maps key restricted for the Play app-signing certificate after its SHA-1 is issued; verify maps in a Play-installed build.
- The current Preview showed blank map tiles and a Google Maps SDK authorization failure. In Google Cloud, enable Maps SDK for Android and permit the Preview package/SHA-1 pair in `docs/release/SIGNING.md`; check the eventual Play app-signing pair separately.
- Accurate Play listing, Data safety, permissions, review access and screenshots submitted; owner completes required declarations.

## Schedule from today

| When | Work and exit check |
|---|---|
| Nov 3–4 | Owner finishes Play verification, approves public identity/contact, recruits 12 testers and supplies phone. We run phone/ESP32 bench tests and fix blockers. |
| Nov 4–6 | Host approved policy/deletion pages, configure SMTP, test real confirmation/reset, produce and inspect final signed AAB. Set up app/listing/declarations and closed test as soon as Console permits. |
| Nov 6–10 | Keep all 12 testers continuously opted in; investigate feedback, BLE/reconnect, ride accuracy, offline sync and Maps. Capture real screenshots and reviewer demo. |
| Nov 10–16 | Regression on the exact Play-installed build; inspect Play pre-launch results; complete store review material. Maintain tester enrollment. |
| Earliest 14 days after the 12th tester joins | Apply for production access when Play makes the action available. Then submit for app review and address its findings. |

The original November 17 public target is **at risk**. If the twelfth tester has not already opted in, the 14-day period alone reaches November 17 or later, leaving no time for production-access and app-review decisions. Do not promise a public date until those gates are cleared.

References: [Play testing requirement](https://support.google.com/googleplay/android-developer/answer/14151465), [testing tracks](https://support.google.com/googleplay/android-developer/answer/9845334), [account verification](https://support.google.com/googleplay/android-developer/answer/10841920), [account deletion](https://support.google.com/googleplay/android-developer/answer/13327111), [Supabase production SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
