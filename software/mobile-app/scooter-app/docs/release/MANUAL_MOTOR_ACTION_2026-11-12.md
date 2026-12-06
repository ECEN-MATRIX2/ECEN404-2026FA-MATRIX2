# Manual motor action — November 12, 2026

The owner reported that Clear fault & enable appeared to press itself. They explicitly chose to retain the combined action, with execution only on their tap.

## Findings

Preview code 9's button eligibility followed `motorAvailable`, which expires using UART age plus elapsed BLE receipt time. With approximately one packet per second, this periodically changed the button's disabled opacity and made it look repeatedly pressed. That visual gate was introduced in the reading-flicker update.

The app also adopted unsolicited pending motor-operation telemetry into its local action controller. This could show a clearing/enabling spinner without an action started in the current app session. Inspection did not find a path that automatically sent the combined motor command on incoming faults or reconnects.

## Code 10 behavior

- The button appearance follows received sample validity, connection state, and real operation locks. It no longer dims solely because the short command-freshness window elapses between packets.
- Every tap still checks the original raw packet and receipt age before any write. Expired data is refused; an attempted action is never queued for an automatic later retry.
- Local action tracking starts only after an explicit request passes validation. Incoming telemetry and queue replies cannot adopt a controller operation as an app request.
- The spinner reflects a locally requested pending action. Controller-reported activity is shown separately and blocks duplicate requests.
- The combined clear-and-enable operation remains available on v4.3. Firmware's existing in-operation acknowledgements/retries are unchanged; the app never replays the combined action automatically.

## Verification

`npm run check` passed: TypeScript, all 29 Jest suites (270 tests), and six database tests. Regression tests cover stable button appearance across command-freshness expiry, no action on passive controller activity, and zero writes across repeated faults/pending telemetry, timers, and reconnects. Existing tests cover exactly one combined action per deliberate request and no replay after disconnect or timeout. No motor command was sent to the physical device during this validation.

Preview artifact: `artifacts/MATRIX2-Preview-1.0.0-rc10.apk` (Android version code 10).

Artifact inspection passed with zero issues across 76 native libraries. The packaged JavaScript was checked for the final manual-action wording and controller-status wording. The signed APK was installed successfully with `adb install -r`; package inspection confirmed version code 10, and the signed-in Dashboard opened with no app data cleared. The phone was still scanning for the ESP32 after installation, so live button behavior could not be verified on hardware. Two UI snapshots showed no automatic action spinner. Screenshot: `artifacts/matrix2-rc10-motor.png`. The motor-action button was not tapped during the device check.
