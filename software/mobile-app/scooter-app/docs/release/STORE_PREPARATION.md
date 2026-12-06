# MATRIX2 store preparation — owner review required

The Play listing and review materials here are drafts. The dedicated MATRIX2 privacy and deletion pages were published on Actable WordPress on November 4; see [the publication record](WORDPRESS_PUBLICATION_2026-11-04.md). Nothing has been submitted to Google Play.

## Listing draft

**App name:** MATRIX2

**Short description:** Connect your scooter, monitor live readings, and save your rides.

**Full description:**

MATRIX2 connects to compatible scooter hardware over Bluetooth so you can see your ride's live readings in one place.

- View reported speed, motor voltage, battery readings, and connection health.
- Record rides and review their duration, locations, and available telemetry summaries.
- Keep recorded rides on your phone and upload completed rides to your account when online.
- Use phone location or compatible scooter GNSS data, search for destinations, and plan routes.
- Review hardware diagnostics and supported motor fault-recovery controls.

Compatible MATRIX2 hardware and firmware are required for scooter telemetry. Available readings depend on the connected hardware; unavailable readings are shown as unavailable. Ride recording requires the app to remain running in the foreground. Maps, destination search, account features, and cloud uploads require an internet connection. Plan and interact with the app while stopped.

**Suggested category:** Auto & Vehicles. The owner should confirm the category, distribution countries, age audience, and content rating in Play Console.

Do not advertise compatibility with all scooters, unattended background recording, guaranteed battery range, or safety certification. Those claims have not been established.

## Review access and hardware explanation

The reviewer needs a dedicated review account with a working backend. Do not use either existing personal account as the review credential. Hardware features require an ESP32 advertising the configured MATRIX2 BLE service and compatible telemetry firmware. Provide a video showing the signed release app connecting to real hardware, receiving telemetry, recording a ride, and reviewing synced history. Explain that low-level command and fault-recovery features require compatible hardware.

Screenshots must come from the actual signed release app on a phone. Suggested sequence: sign-in; dashboard with genuine connected telemetry; map/location view; recorded-ride detail; diagnostics; account deletion. The morning device run will provide these; no fake telemetry screenshots have been prepared as evidence.

## Privacy policy draft content

The WordPress privacy page is https://actable.org/index.php/matrix2-privacy-policy/. The earlier local draft is `sites/matrix2-launch-support/privacy.html`. Both use the owner-approved Actable Development Solutions name and Social@actable.org contact. Do not expose the owner's personal Gmail address as app support.

### Information handled

MATRIX2 uses an account email address and account identifier for authentication and account-based ride storage. Google sign-in may provide Google profile information to the authentication provider. Native authentication sessions are stored using the device's secure storage; the web account-support pages keep session credentials in memory.

The app receives scooter telemetry over Bluetooth, including available readings such as speed, battery, motor voltage, faults, device uptime and firmware/boot identifiers. Recorded rides may contain precise GNSS coordinates, timestamps and telemetry packets. Ride records are stored locally and completed rides are uploaded to the configured Supabase project for the signed-in account.

Location and mapping features use phone location and/or the scooter's GNSS data. Map, search, route, and address-lookup requests may send coordinates and destination queries to Google Maps, Photon/Komoot and OpenStreetMap-based routing/reverse-geocoding services. These services and the hosting providers may process operational request information, including IP addresses, according to their own terms and retention settings.

### Purpose and retention

Account information supports sign-in, recovery and account ownership. Telemetry and ride records support the dashboard, diagnostics, ride history and synchronization. Location supports maps and ride locations. No advertising or analytics SDK has been added in this work.

Account-associated cloud rides and telemetry are retained until the account is deleted; no automatic age-based retention or cleanup policy is implemented. The owner must approve any future retention limits rather than silently deleting old rides. Device copies remain until removed by the app's account-deletion flow or by clearing/uninstalling the app. Offline copies on other devices are not remotely erased by a cloud deletion request.

### Deletion

Users can delete their account from the in-app Account section. The app requires typed confirmation and a final destructive confirmation. Cloud identity and associated database records are deleted; the current device clears only that account's known local records. A web deletion resource is prepared at `sites/matrix2-launch-support` for users without the app, but is not hosted yet. Add its approved HTTPS URL to the policy and Play Console after publication is authorized.

### Security and contact

Cloud and mapping API requests use HTTPS. Native sessions use secure device storage, and cloud access is restricted by the signed-in account. Bluetooth transport/pairing security must be checked on the actual firmware before claiming that every data path is encrypted. The approved support contact and operator identity are in the local policy page; its public URL and final review are still pending.

## Data safety review worksheet

| Data/behavior | Evidence in this code | Owner review needed |
|---|---|---|
| Email, account ID, optional Google profile | Supabase Auth and profiles | Confirm fields and purposes shown in Play's form |
| Precise location and ride times | GNSS packets, ride history, map/search services | Disclose collection and provider processing accurately |
| Scooter/device telemetry | Raw packet uploads including firmware/boot fields | Map actual payload fields to Play's categories |
| App diagnostics | Local Diagnostics and development logs; no crash-reporting service added | Do not claim production crash monitoring exists |
| Service providers | Supabase, Google Maps, Photon and OSM-based services; Sites account-support hosting | Review provider roles and applicable sharing definitions |
| Encryption | HTTPS network requests; secure native session storage | Verify BLE path before answering for all transport |
| Deletion | Restricted self-deletion API and app flow; web source prepared | Host policy and deletion page before submission |
| Audience/permissions | Bluetooth and foreground location; no added ads, billing or background-location service | Complete audience, ads, permissions and content-rating questions truthfully |

This is a worksheet, not an automatically completed or certified Data safety declaration. Store account verification, tester enrollment and review approval remain external requirements.
