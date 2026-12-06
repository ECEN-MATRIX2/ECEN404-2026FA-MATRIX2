# MATRIX2 code-6 Android candidate — November 4, 2026

**Superseded:** Use the [code-8 location-fix candidate](WIFI_LOCATION_FIX_2026-11-04.md) for the Play closed test. This report records the earlier code-6 privacy-link verification.

The owner published the dedicated MATRIX2 support pages on Actable WordPress. See [the publication record](WORDPRESS_PUBLICATION_2026-11-04.md). The app's privacy-policy URL is `https://actable.org/index.php/matrix2-privacy-policy/` in local `.env` and both EAS build profiles. Android version code is 6; version name remains 1.0.0.

## Build results

| Artifact | Package | SHA-256 | Inspection |
|---|---|---|---|
| `artifacts/MATRIX2-Preview-1.0.0-rc6.apk` | `com.taqih.scooterapp.preview` | `75c50990b7450aba8325dd96bffc70640d907148126c0321e85ff01c69a5cb72` | Zero issues; installed over Preview without clearing its session |
| `artifacts/MATRIX2-1.0.0-rc6.aab` | `com.taqih.scooterapp` | `01b93742a9479638c4ef818db5b9a4771bc35df0f833237ab446ad41ad55dbd6` | Zero issues; bundletool validation passed |

Both are signed release artifacts, target API 36, are non-debuggable, disable Android backup, and contain 76 native libraries. The production AAB was not uploaded to Play. The separate production app already on the phone was not modified. Both archives contain the exact published privacy-policy URL in their JavaScript bundle.

The installed code-6 Preview shows **Privacy policy** in Account. Tapping it opened Chrome on the phone and loaded the published `MATRIX2 Privacy Policy` page. Screenshots: `artifacts/matrix2_rc6_account.png` and `artifacts/matrix2_rc6_privacy_loaded.png`.

`npm run check` passed before the final code-6 rebuild (typecheck, 29 Jest suites/261 tests, 6 database tests). The release configuration test passed and Expo Doctor reported 18/18 checks. The WordPress pages each returned HTTP 200 and the public WordPress API reported `status=publish` for both.

## Build-cache finding

The intervening code-5 archives passed native archive inspection but reused a stale JavaScript bundle and omitted the newly configured privacy link. **Do not upload code 5.** The local Android preparation script now declares `.env` as an input to the Gradle JavaScript bundle task, and the local build script supports `--rerun-tasks`. The code-6 Preview was built with `--rerun-tasks`; the code-6 production bundle rebuilt its JavaScript after the preparation change. Archive content and installed UI were checked after both builds.

## Remaining launch work

- Test the WordPress email deletion request path and in-app deletion with a disposable account, including support inbox handling. The web page does not automatically delete accounts.
- Configure production Supabase SMTP and test confirmation/reset email delivery.
- Complete Play listing and declarations, upload the code-6 AAB to closed testing, recruit the required testers, and start the timed closed test. No Play upload has occurred in this session.
- Obtain the Play app-signing SHA-1 for Maps and verify Maps in a Play-installed build.
- Perform supervised full-scooter telemetry and moving-ride tests. The current device evidence covers stationary BLE/GNSS recording and cloud recovery.
