# MATRIX2 UI refresh

The dashboard uses a separate charcoal, sage, and green palette. Sign-in, Location,
BLE, and Diagnostics retain the existing light backgrounds and burgundy accents.
The speed dial, battery, and motor status are the dashboard's primary cards.
The Location screen opens onto a full-screen, full-color route map. Search and
Parks/Coffee shortcuts float at the top; route planning and directions stay at
the bottom. GPS acquisition happens automatically and the first fix centers the
map. The map is never dimmed while waiting for location. Permission errors have
a compact retry control. BLE/GPS status and expandable scooter GNSS metrics live
on the Dashboard.
The previous Follow/Look Around map and controls have been removed.

## Interaction

- Successful authentication fades the form out and slides/fades the dashboard in.
  Password recovery and sign-out use the same transition without bypassing auth.
- Swipe horizontally on screen content to move through the visible tab order:
  Location, Dashboard, BLE, Diagnostics. Vertical scrolling still scrolls content.
  Maps and destination/command inputs protect their own gestures. Tabs remain an
  accessible alternative.
- System reduced-motion preferences disable charge travel and screen transitions.
- Battery charge is clamped to 0–100, filled green, and labeled as simulated to
  match the existing telemetry protocol. Fresh charging telemetry shows bolts
  traveling toward 100%. Stale, lost, disconnected, and full readings do
  not run the charging loop. Missing readings show an unavailable value.

## Routes and location

1. Use a fresh scooter GNSS fix when BLE is connected. Otherwise phone GPS starts
   automatically on the focused map/routing screen and requests foreground permission
   if needed. A recent phone fix can center the map while live GPS starts. Invalid,
   stale, lost, or disconnected scooter fixes trigger phone fallback. The map
   chooses its source automatically. Scooter telemetry metrics remain separate
   from phone coordinates in the Dashboard's Location & GPS card.
2. Search explicitly by place or address. Parks/Coffee (including typed "near me"
   category searches) use category-filtered Photon reverse lookup within 5 km,
   require a current location, and show results nearest first with distances.
   If GPS is still starting, the nearby search runs as soon as a fix is ready.
   Named place/address searches wait for a current location, constrain the provider
   to a local bounding box, discard matches farther than 10 miles, and sort
   remaining matches by straight-line distance. Empty local results never
   trigger a worldwide fallback.
3. Select a result to fetch a real cycling route. The Location screen shows its geometry,
   estimated duration, distance, and step-by-step directions. A source fallback
   preserves the destination and replans when the replacement fix is ready.
4. **Update route** replans from the current selected source. **Navigate in Maps**
   opens Google Maps cycling directions with that source's coordinates as origin
   and requests avoidance of highways and toll roads.
   The external Maps app manages live turn guidance; the Location directions are
   a route overview, not background navigation, voice guidance, or auto-rerouting.

Route planning also rejects destinations farther than 10 miles and rejects
responses explicitly containing driving-mode steps or motorway/trunk road
classes. The bike provider does not guarantee complete road classifications;
Google Maps avoidance parameters are preferences, not a road-safety guarantee.
Cycling access is not identical to scooter access. The UI labels the profile and
estimate. It does not claim a scooter-specific legality or battery-range model.

## Providers

- Named search: Photon public demo (`https://photon.komoot.io/api/`).
- Nearby parks/cafes: Photon category-filtered reverse lookup (`https://photon.komoot.io/reverse`).
- Cycling routes: FOSSGIS bike OSRM (`https://routing.openstreetmap.de/routed-bike/route/v1/cycling`).
- Map display: Google Maps on Android and iOS via `react-native-maps` with
  `PROVIDER_GOOGLE`. There is no OpenStreetMap or Apple Maps display fallback.
  Without a Google key, the screen shows an unavailable state and avoids mounting
  the native SDK. Search and cycling routing still use the providers above;
  OpenStreetMap routing-data credit refers to those routes, not the basemap.

### Configure Google Maps

1. Create a Google Cloud project with billing enabled and enable **Maps SDK for
   Android** and/or **Maps SDK for iOS** for the platforms you build.
2. Put `EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY` and/or
   `EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY` in your local `.env` and EAS build
   environment. `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` remains a shared fallback for
   existing configurations. Prefer separate platform-restricted keys.
3. Restrict the Android key to package `com.taqih.scooterapp` and the signing
   certificate SHA-1 for each build you use. Restrict the iOS key to your app's
   bundle identifier. Restrict each key to its corresponding Maps SDK.
4. Rebuild the native app after configuring the key: `npx expo run:android` or
   `npx expo run:ios` on macOS, or use the corresponding EAS build. Native
   configuration changes require prebuild if you build from existing generated
   native folders: run `npx expo prebuild --platform android` (or `ios`) first.
   Restarting Metro alone cannot add a key to the native app.

`app.config.js` wires these values to `android.config.googleMaps.apiKey` and
`ios.config.googleMapsApiKey` for the installed Expo/react-native-maps versions.
Keys are embedded in the native app; platform and API restrictions are required.
This workspace does not currently have a Google Maps key configured, so the map
cannot load Google tiles until you supply one and rebuild. Search and routing
continue working with the existing providers.

See [Google Maps Android setup](https://developers.google.com/maps/documentation/android-sdk/start)
and [react-native-maps setup](https://github.com/react-native-maps/react-native-maps/blob/master/docs/installation.md).

Search and routing are explicit, abortable, time limited, and throttled to at most
one request per provider per 1.1 seconds in the app. Public services are suitable
for development/light use and have no availability guarantee. For a production
rollout, configure a hosted service or self-hosted compatible endpoint through
`EXPO_PUBLIC_PLACE_SEARCH_URL`, `EXPO_PUBLIC_NEARBY_PLACE_SEARCH_URL`, and
`EXPO_PUBLIC_BIKE_ROUTING_URL` (base URLs).
Phone/GNSS coordinates are sent to the selected search/routing providers when
searching/planning. The Maps button sends the selected origin/destination to Maps.

References: [Photon](https://github.com/komoot/photon),
[FOSSGIS usage policy](https://routing.openstreetmap.de/about.html),
[OSRM API](https://project-osrm.org/docs/v5.24.0/api/).

## Device review

The Expo location permission plugin was added; rebuild the native development
client to apply permission descriptions, especially on iOS. No production
dependencies were added. The MapLibre dependency and plugin have been removed. Existing react-native-maps,
location, navigation, and icon packages are reused.

Before shipping, review on Android and iOS: sign-in transitions; swipe direction
and map panning; small screens and large text; GPS permission denial/retry; fresh
and stale GNSS; charging and full battery; route bounds and offline errors.
Hardware permissions, native gestures, and native map rendering require device
validation. Android JavaScript export and automated tests do not replace it.
