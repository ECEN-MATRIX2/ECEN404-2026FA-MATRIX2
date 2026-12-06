# MCU SOC readiness — November 12, 2026

The owner expects state-of-charge telemetry from the motor MCU over UART and asked for JSON packet support without knowing the field name.

## Verified mapping

Inspection of `NIU_Comms_v4_3.zip` and the matching local MATRIX2 firmware sources established the existing NIU2 contract:

- UART `socCentiPercent` is 0–10000, valid only with `SOC_VALID` (flag value 2).
- ESP JSON already exports `battery_percent = socCentiPercent / 100.0`, or null if SOC/link data is unavailable.
- `DEMO_SOC` (256) becomes `battery_estimate_demo`; `SIMULATED` (512) becomes `motor_simulated`.

The app's current JSON parser, fragmented BLE receiver, ride queue, and cloud schema already accept this representation. No speculative new JSON alias, UART parser, voltage-to-SOC conversion, firmware change, or database migration was added.

## Changes

Dashboard and Diagnostics now distinguish MCU-reported SOC, the existing demo bench estimate, simulated values, and source-unconfirmed telemetry. The percentage remains the received value; unavailable SOC stays null. BLE's parsed telemetry includes the demo/source flag alongside the percentage. The MCU transport contract and a sample JSON packet are documented in `docs/MCU_SOC_TELEMETRY.md`.

## Validation

TypeScript and the complete check passed: 31 Jest suites, 284 tests, and seven database tests. Regression coverage verifies fragmented JSON with SOC 0, 0.01, 73.25, 100 and null; the actual notification/ride-capture path; source-aware UI labels; local raw-packet preservation; and MCU percentage/source metadata in PostgreSQL storage and cloud summaries.

Preview code 13 artifact: `artifacts/MATRIX2-Preview-1.0.0-rc13.apk`.

At the start of this task no USB devices were attached. After the owner reconnected, the phone was available through ADB; the only Windows COM port was the Samsung phone modem, not an MCU UART port. Consequently the UART field mapping was established from source, not a new physical UART capture. The upcoming MCU firmware's live SOC output remains to be verified.

The signed code-13 APK passed artifact inspection with zero issues across 76 native libraries and was successfully installed over Preview. Package inspection confirmed version code 13. The signed-in Dashboard opened and correctly displayed unavailable battery data with an unconfirmed source while scanning for the scooter, rather than inventing an SOC value or claiming a bench estimate. Screenshot: `artifacts/matrix2-rc13-dashboard.png`. The phone was still searching for the ESP32 after installation; no new MCU SOC packet was captured and no motor command was sent.

## Battery % label — Preview code 14

At the owner's request, changed the visible State of charge / SOC labels to Battery % on Dashboard, Diagnostics, and BLE, including accessibility and availability text. Percentage units and packet fields are unchanged. TypeScript and all 12 dashboard tests passed. The code-14 APK passed inspection with zero issues and was installed successfully over Preview.

The connected phone then showed **Battery %: 86.1%**, with “Reported by MCU over UART” and live telemetry. This confirms the MCU-identified percentage is reaching the app display through the existing JSON path. It is not a raw UART frame capture or calibration check. Screenshot: `artifacts/matrix2-rc14-battery-label.png`. The account session was retained and no motor command was sent.
