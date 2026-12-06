# MATRIX2 location prompt fix — November 4, 2026

## Finding and fix

With phone location disabled, Google Play services repeatedly displayed a **Location Accuracy** dialog over the signed Preview. Tapping “No thanks” dismissed it for less than a second, then it returned. The app process did not restart. The phone GPS fallback was starting an Expo location watcher using `mayShowUserSettingsDialog`'s default `true` value whenever no fresh scooter GNSS fix was available.

The phone fallback now checks whether phone location services are enabled before requesting permission or starting a watcher. Its watcher sets `mayShowUserSettingsDialog: false`, so declining Google's improved accuracy setting does not trigger another dialog. Scooter GNSS remains the preferred source whenever a fresh BLE fix is available. Stationary GNSS reverse geocoding was also reduced from one request per second to movement-based refresh (30 m, 90 s fallback, 15 s minimum request gap).

## Code-8 artifacts

| Artifact | Package | SHA-256 | Inspection |
|---|---|---|---|
| `artifacts/MATRIX2-Preview-1.0.0-rc8.apk` | `com.taqih.scooterapp.preview` | `b68965331c5aa61f346bf28344fb130f757ce1b57951913b1aec9c76072e32b7` | Zero issues; installed over Preview without clearing the signed-in session or saved rides |
| `artifacts/MATRIX2-1.0.0-rc8.aab` | `com.taqih.scooterapp` | `755d8b244ae7cce449fdbb71c47dd5dadc07d69a758bbc1e1a7e4142e42f792f` | Zero issues; bundletool validation passed |

Both have version name 1.0.0 and Android version code 8. The production AAB contains the published privacy URL and the updated location code. It has not been uploaded to Play. Code 6 and code 7 are superseded and should not be uploaded for the closed test.

Final `npm run check` passed: TypeScript, all 29 Jest suites, and all six database tests. The new phone-location-off test covers the GNSS path and absence of a phone permission request.

## Device verification

- On the connected Samsung SM-S156V, `adb shell cmd location is-location-enabled` returned `false` before and after the fix. The phone setting was left off as the owner intended.
- On code 7, the system dialog returned within about 0.7 s after “No thanks”; screenshots `artifacts/matrix2_dialog_0.png` and `artifacts/matrix2_dialog_1.png` captured the transition.
- On installed code 8, Dashboard opened without the dialog. The Location tab displayed the scooter position marker while phone location remained off, demonstrating the map origin came from BLE GNSS. Screenshot: `artifacts/matrix2_rc8_gnss_phone_off.png`.
- During a 20 s Location-screen recording, the app retained one process ID, the dialog did not return, and phone location remained off. A later UI inspection again found no Location Accuracy dialog. Recording: `artifacts/matrix2_rc8_location_off_20s.mp4`.
- No motor commands were sent, phone settings were not changed, and existing ride data was preserved.

The phone test was stationary. Full scooter movement, loss of GNSS signal, and a Play-installed build remain to be tested separately.
