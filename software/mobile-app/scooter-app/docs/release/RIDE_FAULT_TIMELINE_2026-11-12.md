# Ride fault timeline — November 12, 2026

Ride details now contain Overview, Faults, and Samples tabs. Overview includes a direct link to the fault timeline.

## Recorded behavior

- Reconstructs fault feedback from the original raw ride packets and their stored phone receipt timestamps. The existing local/cloud packet payloads already retain motor/throttle codes, reasons, link validity and history fields; no migration or rewrite of saved recordings is needed.
- Names motor and throttle faults using the supplied v4.3 ESP firmware's `motor_client.h` definitions, retains unfamiliar codes by number, and includes the reported controller reason.
- Groups persistent reports, records code changes, and records clears only when a fresh explicit zero is received for that fault source. A fault already present at the first usable sample is described as present at that reading, without inventing an earlier onset.
- Marks missing packets, stale status, receipt gaps, clock changes and controller restarts as incomplete feedback. Missing feedback does not produce a fault-clear event.
- Uses same-boot, newly updated `last_*` history within the recorded uptime interval to identify transient faults between BLE samples. Estimated timestamps are labeled “About”; the exact onset/clear was not sampled. History from before the recording is excluded.
- Shows still-reported faults at the last available reading and distinguishes unavailable history/network errors from an explicitly healthy recording.

## Local and cloud access

Local reads join the recording to its owner and preserve sequence/receipt time. Cloud reads filter by owner and ride, paginate by sequence until an empty page, and therefore support long rides and server row caps below the requested page size. Closing or switching details cancels the previous cloud request and ignores late responses. Complete local recordings work offline; partial cloud reads/errors are surfaced rather than reported as a clean ride.

## Validation

`npm run check` passed: TypeScript, 33 Jest suites (304 tests), and eight database tests. Tests cover fault transitions, persistent reports, both fault sources, unknown codes, explicit clears, gaps/nulls/reboots, transient controller history, bad times, more than 1000 cloud packets, short server pages, cancelled requests, UI error/empty states, raw timestamp retention, and local account isolation.

Preview artifact: `artifacts/MATRIX2-Preview-1.0.0-rc15.apk`, Android version code 15.

The signed APK built successfully and passed artifact inspection with zero issues across 76 native libraries. The phone disconnected from USB before installation and remained absent from `adb devices`; code 15 has not yet been installed or visually verified on hardware. The owner was asked to reconnect it. No physical motor command or recording action was triggered during this work.

The timeline is limited to feedback actually retained by the recording. It cannot reconstruct every transient fault when neither an active sample nor a matching controller-history update was captured. Older sessions with no raw fault telemetry are marked unavailable.
