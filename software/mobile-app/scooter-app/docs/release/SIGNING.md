# Android signing and versions

The latest local candidates use version name `1.0.0` and version code `4`; see [the November 4 report](OVERNIGHT_REPORT_2026-11-04.md). The code-3 paragraph below documents the earlier candidate.

The upload key was generated locally for this release preparation. It is stored in `.local/android-signing/matrix2-upload.p12`; its random password is in `.local/android-signing/password.txt`. `credentials.json` refers to it for EAS. None of these files is committed. Keep an encrypted backup before relying on this key for future uploads.

Public certificate fingerprints:

- SHA-1: `CA:65:A0:8F:81:E8:F7:1C:83:17:FA:43:9D:45:8F:E2:E0:B0:A1:F0`
- SHA-256: `6F:42:21:75:AF:BC:FB:5A:7D:D3:5F:69:AD:09:C5:7D:EB:06:BA:06:9C:4B:F6:B6:61:D9:9E:8D:B2:C7:EC:F7`

These fingerprints are safe to share with Google Maps configuration; the keystore and password are not.

Production package: `com.taqih.scooterapp`. Isolated Preview package: `com.taqih.scooterapp.preview`. Both local builds use this upload key. An older debug-signed app with the production package cannot be updated with this key. Use Preview alongside it; do not uninstall the old app to work around the mismatch.

The Android launch candidate uses version name `1.0.0` and version code `3`. Expo's remote version counter was `2` before the production candidate build; the production profile auto-increments it. The root `android.versionCode` also sets `3` for local builds. Future local releases must be aligned with the current remote counter and have a higher version code than releases already distributed.

Google Play App Signing uses a separate app-signing certificate after enrollment. Add that certificate's SHA-1, not just this upload key's SHA-1, to Android Maps restrictions for store-installed builds. No Google Play service-account credential has been created or uploaded during this work.
