# Dashboard, Diagnostics, and location refresh — November 12, 2026

## Changes

- Removed the extra Gauge scale / 14.9 MPH row below the speed dial. The dial's own scale markings remain.
- Moved Motor status and its manual recovery controls from Dashboard to Diagnostics. Start/End Ride controls remain on Dashboard.
- Rebuilt Diagnostics using the shared maroon palette, with connection status, three live metrics, active issues, Motor status, and Ride history.
- Consolidated Session Logs and Ride history by recording ID. The history combines local queue summaries, cloud summaries, and older owned local sessions. Each ride has an Overview and a Samples view, retaining local distance/voltage/temperature measurements and the recorded sample details. No stored data was migrated or deleted.
- Changed tab order to Location, Dashboard, Diagnostics, BLE.
- Removed the hard-coded continental US map starting region. Google Maps now mounts after a valid location is available, at a neighborhood zoom. A locating state appears beforehand. After initialization, temporary GPS loss preserves the map/camera, and normal fixes do not override the rider's pan/zoom. A one-time current phone-position request runs alongside the cached-position lookup and ongoing watch to obtain an initial fix promptly, without showing Android location-settings dialogs.

## Validation

TypeScript and the full check passed: 31 Jest suites, 273 tests, and six database tests. Coverage includes history deduplication, preservation of older sessions, the initial phone fix, native map initialization at the rider's position, route framing, and manual motor-action behavior. The motor-control tests now target MotorStatusCard directly after its relocation.

Preview artifact: `artifacts/MATRIX2-Preview-1.0.0-rc11.apk`, Android version code 11.

## Device verification

The signed APK passed artifact inspection with zero issues across 76 native libraries and was installed over Preview with `adb install -r`. Package inspection confirmed version code 11. The account session and saved rides were retained.

On the USB-connected Samsung SM-S156V:

- Dashboard showed the speed dial without the extra Gauge scale row, and the tab order was Location, Dashboard, Diagnostics, BLE.
- Diagnostics displayed the redesigned connection summary, live metrics, active issues, and relocated Motor status while BLE telemetry arrived.
- One Ride history list displayed nine saved rides. Opening Ride #009 showed its duration, local distance/voltage/temperature measurements, speed/battery summary, and the Samples tab correctly displayed its recorded samples.
- Location displayed Google Maps at neighborhood/street level around the current phone position with a visible position marker. It did not show the continental US view.
- No clear/enable command or recording action was triggered during the UI check. No startup/runtime exception or Maps authorization failure appeared in the inspected app log.

Screenshots: `artifacts/matrix2-rc11-dashboard.png`, `artifacts/matrix2-rc11-diag-top.png`, `artifacts/matrix2-rc11-history.png`, `artifacts/matrix2-rc11-ride.png`, `artifacts/matrix2-rc11-samples.png`, and `artifacts/matrix2-rc11-map.png`.

## BLE command controls removed — Preview code 12

At the owner's request, removed the BLE Commands section, preset command buttons, typed command input, Send button, and their screen handlers/styles. Connection controls, telemetry, and event logs remain. Diagnostics retains the manually triggered motor recovery action.

TypeScript passed. `artifacts/MATRIX2-Preview-1.0.0-rc12.apk` passed artifact inspection with zero issues and was installed over Preview without clearing data. Package inspection confirmed version code 12. On the connected phone, BLE showed live telemetry and Connection followed directly by Test Run Checklist, with no Commands section. Screenshot: `artifacts/matrix2-rc12-ble.png`.
