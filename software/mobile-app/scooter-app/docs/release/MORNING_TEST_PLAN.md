# Morning device test — preserve the current app

Phone testing was explicitly deferred by the owner. No phone has been installed, reset, uninstalled, or used to operate scooter hardware during overnight work.

## First 15 minutes

1. Finish any Play Console identity/contact verification steps. Keep recruiting at least 12 testers so the 14-day closed-test window can start promptly after app setup is accepted.
2. Connect the Android phone by USB and approve USB debugging if comfortable. Keep the existing app installed. Install `artifacts/MATRIX2-Preview-1.0.0-telemetry-fix.apk`; its package is `com.taqih.scooterapp.preview` and its storage is separate. This includes the bike-routing/map-focus update and the nullable-motor telemetry parser repair. The original overnight APK is retained separately.
3. Confirm the maroon scooter icon, app startup, navigation and sign-in screen. Test Google login: it should return to MATRIX2 Preview, not the old app. Email confirmation and reset delivery require separate testing; use the owner's own accounts, not another person's address.
4. With the owner present, power the compatible scooter/ESP32 and test Bluetooth permission denial and approval, connect, live readings and disconnect. Do not send fault-clear or enable commands until the hardware bench procedure is approved.
5. Record a short controlled ride or safe bench session. End it, refresh history, restart the app and confirm it is still present. Verify the profile/ride appears in Supabase under the same signed-in user.

## Before closed testing

- Search for a nearby destination and select it. Confirm street-level focus while loading, then a clear route between origin and destination. Try a short route and a longer local route in portrait/landscape. Editing a search and new GPS readings should preserve the camera; explicit recenter should work. The **Bike navigation** action should open Google Maps in bicycle mode with the correct endpoints.
- Record offline, restart, restore internet and retry twice. The cloud ride should contain the exact saved packet count and no duplicates.
- Repeat Bluetooth off/on, out-of-range reconnect, ESP32 reboot, GPS/no-fix and denied location. Confirm unknown/stale readings are never presented as live.
- Compare account A and account B locally and remotely. Verify account B cannot see A's history or Diagnostics records. Never delete either original account for a test; use a dedicated disposable account for deletion.
- Test deletion with network unavailable, then online, on the disposable account only. The app requires a disconnected scooter, no active ride, typed DELETE and final confirmation.
- Test screen lock and app background/foreground. V1 requires foreground recording; do not advertise background recording until explicitly implemented and validated.
- Verify Maps keys are authorized for Preview's package and upload certificate. Grey/blank map tiles can indicate an API-key restriction mismatch even when location coordinates work.
- Run a longer ride and inspect battery use, disk use, packet counts and virtualized Diagnostics scrolling.

The local deletion webpage and privacy/store drafts need owner approval and authorized HTTPS hosting before public submission. The actual store candidate also needs privacy/support URLs, screenshots, Data safety, content rating and review access information. No public release was made overnight.
