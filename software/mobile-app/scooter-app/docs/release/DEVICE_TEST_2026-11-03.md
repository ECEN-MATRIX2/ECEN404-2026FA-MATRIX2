# Android device check — November 3, 2026

November 4 follow-up: stationary offline restart and cloud resynchronization pass on the installed code-4 Preview. See [the November 4 report](OVERNIGHT_REPORT_2026-11-04.md) for packet counts, the history refresh fix, and current artifacts. The older “still to validate” notes below describe the November 3 state.

Device: Samsung SM-S156V, Android API 36. The owner connected the phone by USB and authorized debugging. The existing `com.taqih.scooterapp` package was present and was not removed or modified.

## Confirmed

- `artifacts/MATRIX2-Preview-1.0.0-bike-routes.apk` installed successfully as the separate `com.taqih.scooterapp.preview` package.
- Preview opened to the MATRIX2 sign-in screen without Metro. No startup exception appeared in the app process log.
- The owner completed Google sign-in on the phone and reached the Preview dashboard. This confirms the OAuth callback returned to the correct package on this device.
- The owner confirmed precise foreground location was allowed. Android reports location and both Bluetooth permissions granted to Preview.
- Preview connected to the advertising `ESP32_MATRIX2` over the expected NUS service and characteristics. The BLE screen showed **Connected** while telemetry remained **Offline**. A read-only `STATUS?` was sent and the BLE screen displayed complete JSON lines, but no parsed packet.
- The owner confirmed the ESP32 was powered with no connection to the scooter or motor. A passive read from its COM4 serial port captured valid v4.3 JSON. With the motor absent, the firmware sends `motor_simulated: null` and `battery_estimate_demo: null`; the first app build rejected the former as an invalid control field. The parser was changed to accept those unknown flags without inventing speed, battery, or motor readings. A fresh real serial packet passed the updated parser.
- `artifacts/MATRIX2-Preview-1.0.0-telemetry-fix.apk` was built, passed APK inspection with no issues, and installed **over Preview without clearing its account session**. On the phone, BLE showed a parsed v4.3 packet with nullable motor fields. The last-update time advanced as packets arrived. Disconnecting immediately changed BLE and telemetry to Offline and cleared the last update; reconnecting restored parsed packets. The currently installed APK labels the missing motor data “Telemetry: Stale”; source now uses “Telemetry: Partial” and “Motor data unavailable” for the next build.
- TypeScript passed and 67 focused telemetry, motor-recovery and freshness tests passed after these changes. Temporary packet data captured for validation was removed; the phone's stay-awake setting was restored to its original value.
- The Location tab initially showed blank Google Maps tiles and an authorization failure. The owner added `com.taqih.scooterapp.preview` with SHA-1 `CA:65:A0:8F:81:E8:F7:1C:83:17:FA:43:9D:45:8F:E2:E0:B0:A1:F0` to the existing Android app restrictions on the Maps key. After restarting Preview, the map rendered streets and labels on the phone. A fresh device log showed Maps SDK startup messages and no authorization failure. The existing production package restriction remained listed in Google Cloud Console. The eventual Play-signed production app needs its separate Play app-signing SHA-1.
- On the phone, searching for Hensel Park returned nearby results and a selected destination produced a visible 0.8 mi cycling route. The settled camera showed both ends of the route at street level. Bike navigation opened Google Maps with Bicycle selected and the correct nearby endpoints. No ride or motor action was started.
- Five consecutive read-only COM4 serial packets from the ESP32 reported `gnss_fix: true`, 14–15 satellites, HDOP 0.80, and stable nearby coordinates with small sample-to-sample changes. Preview remained connected over BLE and displayed Scooter GNSS: Fix, matching coordinates, 15 satellites, HDOP 0.80, and a current update time in its expanded GPS details. This confirms the GNSS data reached both ESP telemetry and the Android app while the scooter motor was disconnected.
- Preview displayed a completed November 3 stationary recording with 194 packets and GNSS start/end locations after the app had been restarted. A read-only query of the live Supabase project found the same ride with `upload_complete = true`, 194 stored packets, contiguous sequence numbers 0–193, and both GNSS endpoints in the summary view. Speed and battery remained unknown, as expected with the motor disconnected. This validates one device-to-local-to-cloud recording path; moving rides and offline recovery remain untested on the phone.

Local screen captures are under `artifacts/preview-*.png` and are excluded from Git. They document the device check; they are not final Play screenshots. The installed APK predates the new in-app privacy link.

## Still to validate on this phone

- Check route framing for a longer destination, landscape orientation, and location changes during a route.
- Rebuild with the status-wording update, reboot the ESP32, and confirm stale readings do not look live. Repeat telemetry checks with the real motor/scooter attached under an approved stationary bench procedure. No motor-control or fault-clear command was sent in this check.
- Record a controlled moving ride with the motor connected. Repeat with an offline interruption and app restart, checking recovery and deduplication. Use a disposable account for deletion and account-isolation checks.
- Install the eventual final Play build and verify its privacy link, signed package, permissions, Maps key, and review flow. The current Preview check does not sign off the production bundle.
