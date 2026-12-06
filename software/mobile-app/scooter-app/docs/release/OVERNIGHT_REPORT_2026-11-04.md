# MATRIX2 Android overnight readiness check — November 3–4, 2026

Later November 4 update: the dedicated MATRIX2 privacy and deletion pages are now [public on Actable WordPress](WORDPRESS_PUBLICATION_2026-11-04.md). The [code-6 Preview and production artifacts](RELEASE_CANDIDATE_2026-11-04.md) contain the privacy URL, and the installed Preview link opened the published policy. Code-5 archives reused a stale JavaScript bundle and must not be uploaded. The original code-4 artifact and blocker descriptions below document the earlier state.

## Result

Stationary ride recording, offline recovery after a forced app restart, and Supabase resynchronization passed on the connected Samsung SM-S156V with the motor disconnected. The live Supabase database is running and received all recorded packets without duplicate ride or packet keys. The separate Preview APK is installed on the phone. A signed production AAB was built and inspected locally; it was not uploaded or published.

## Change

- Fixed `RideRecorder.tsx` so the local history is recomputed when ride synchronization status changes. Before the fix, a recovered offline ride stayed hidden until “Retry upload / refresh history” was tapped. On the installed Preview, the recovered ride appeared immediately after restart.
- Increased `android.versionCode` from 3 to 4 for the new Preview and production candidates. Version name remains 1.0.0.

## Device and database evidence

- Before the offline tests, Wi-Fi and mobile data were both enabled. They were disabled while Preview stayed connected over BLE to the ESP32. No motor was connected and no motor commands were sent.
- First offline manual ride: the app was force-stopped mid-recording, restarted without internet, and displayed the local ride with cloud upload pending. Restoring internet automatically uploaded ride `session_mw1o5024_jg5whlr9`: 34 packets, sequence 0–33, `upload_complete=true`.
- After installing code-4 Preview, a second offline manual ride was force-stopped mid-recording. On restart, Ride #003 appeared automatically next to the prior two rides while cloud history was unavailable. After internet returned, Preview displayed “Saved rides synced to cloud.” Supabase ride `session_mw1ok9o2_vqofig1l` has 27 packets, sequence 0–26, `upload_complete=true`, with GNSS start/end locations. Speed and battery remain null, as expected with the motor disconnected.
- Two manual refresh/retry taps after sync left 3 rides and 255 packet rows, all 255 with distinct `(ride_id, sequence)` keys. The original 194-packet ride remains present.
- The two new stationary test rides were recorded under the already signed-in phone account and left in its history for review. No pre-existing ride was removed.
- Restored Wi-Fi and mobile data to their original enabled settings (`1`/`1`), confirmed internet connectivity, and confirmed Android location remains enabled. No stay-awake setting was changed.

## Tests and artifacts

- `npm run check`: typecheck, 29 Jest suites/261 tests, and 6 database tests passed.
- Account page tests 6/6, deletion page tests 4/4, release configuration test 1/1, and Expo Doctor 18/18 passed.
- `artifacts/MATRIX2-Preview-1.0.0-rc4.apk`: signed code-4 Preview package, installed over the existing Preview without clearing its session. SHA-256 `5e8994ffc608b5aba82bbee5f3512361d2e17d7cbff4918ef095774b4fe3ce14`.
- `artifacts/MATRIX2-1.0.0-rc4.aab`: signed code-4 production package, passed bundletool and archive inspection. SHA-256 `c95fd0d77fb54e5edf4c23e3c187f867be9439c4ff848be4ed7cae281e8f8dc6`.
- Both artifacts target API 36, are non-debuggable, disable Android backup, and passed the artifact inspector with zero issues. The production app already on the phone was untouched. Local screenshots under `artifacts/ride_*_rc4.png` document recording, offline recovery, and resync.

## Still required before Play submission

1. Approve and host the privacy and account-deletion pages on public HTTPS URLs. `EXPO_PUBLIC_PRIVACY_POLICY_URL` is still unset, so the code-4 AAB is an inspected candidate, not the final Play submission build. Rebuild and verify the policy link after the URL is configured.
2. Confirm Play Console verification and closed-test eligibility, then add the required testers and start the actual Play closed test. [Google's current guidance](https://support.google.com/googleplay/android-developer/answer/14151465) says new personal developer accounts need at least 12 continuously opted-in testers for 14 days before applying for production access. Direct Preview installs do not count. If this has not started, the original November 17 public target is at risk.
3. Configure and test production email delivery for signup, password reset, and the deletion flow. Complete listing, Data safety, review access, genuine screenshots, and other Play declarations.
4. Get the Play app-signing certificate SHA-1 from Console, add the production package/fingerprint to the Maps key restriction, and test Maps in a Play-installed build. The Preview package/fingerprint already renders Maps on the phone.
5. With the full scooter connected and a safe supervised test setup, validate actual motor telemetry, automatic start/idle end, a moving ride, and interruption behavior. This check only established stationary GNSS/BLE recording and cloud recovery.

During the overnight device run, no existing records were deleted, no services were purchased, and nothing was published publicly. Later November 4, the owner published the two Actable support pages described at the top of this report.
