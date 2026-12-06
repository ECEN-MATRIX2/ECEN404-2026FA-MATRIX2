# MATRIX2 reading flicker fix — November 12, 2026

Follow-up: Preview code 10 removes the periodically dimming button freshness gate described below. The raw-packet freshness check remains in the command handler. See [Manual motor action](MANUAL_MOTOR_ACTION_2026-11-12.md).

The owner reported live readings periodically turning blank/Unknown, approximately every one or two seconds, in MATRIX2 Preview.

## Cause and change

The app added elapsed BLE receipt time to the ESP's reported motor UART age. With telemetry published approximately once a second, a valid sample could reach the one-second motor deadline before its replacement arrived. Polling then masked speed, voltage, battery, and motor state until the next packet, creating a repeating blank/value cycle.

Display freshness now uses the UART validity reported in the received sample and the existing three-second BLE receive timeout. A packet reporting an invalid or expired motor link clears the motor readings immediately; missing BLE packets clear them at three seconds; disconnect clears them immediately. A valid sample stays visible between ordinary packet arrivals.

Motor-command eligibility remains stricter: `motorAvailable` expires using reported UART age plus elapsed receipt time. The recovery button respects that eligibility, and the command handler independently checks the original raw packet and receipt age before sending anything. No motor protocol deadlines were changed.

The connection-duration interval now belongs to its label's hook instead of broadcasting a new connection context every second. Telemetry polling publishes freshness changes instead of a clock value four times a second.

## Validation

- TypeScript passed.
- Full check passed: 29 Jest suites, 267 tests, and six database tests.
- Afterward, the connection-duration hook assertions passed in the 14-test connection suite, and an additional dashboard regression passed in the 13-test dashboard suite.
- Regression coverage exercises 1.75-second packet intervals without blank readings, three-second telemetry loss, immediate invalid UART masking, unchanged-state polling, and rejection of motor commands after their stricter freshness deadline.
- Preview code 9 APK: `artifacts/MATRIX2-Preview-1.0.0-rc9.apk`. Artifact inspection passed with zero issues across 76 native libraries.

## Device status

The connected Samsung SM-S156V initially had Preview code 8 open. It was scanning for `ESP32_MATRIX2` with no live packets. Live hardware verification requires the ESP32 to be powered and advertising in the setup that exhibited the problem.

Code 9 was installed successfully with `adb install -r` and opened to the signed-in Dashboard. The account session was retained and no app data was cleared. Package inspection confirmed version code 9. Startup logs contained no React Native exception or Android crash. The phone still showed “Finding your scooter” after installation, so live telemetry behavior remains unverified on hardware. Screenshot: `artifacts/matrix2-rc9.png`.
