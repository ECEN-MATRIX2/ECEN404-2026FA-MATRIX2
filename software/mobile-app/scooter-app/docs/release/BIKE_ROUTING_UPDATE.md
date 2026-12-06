# Bike routing and map focus update

Implementation/builds: October 28, 2026. Final package handover verified November 2, 2026 (America/Chicago). App source commit: `ae66f2b`.

The route planner remains cycling-only. The Google Maps handoff explicitly uses `travelmode=bicycling`, preserves the selected destination and current origin, and requests highway/toll avoidance. The in-app planner uses the dedicated FOSSGIS cycling service; the Google basemap does not itself compute that in-app route. A mistakenly configured driving endpoint is now rejected instead of requested. The navigation action is labelled **Bike navigation**. Once Google Maps is open, its own controls remain under the user's control. [Google Maps travel modes](https://developers.google.com/maps/documentation/urls/get-started)

The camera previously combined 145/175 pixels of map padding with 170/240 pixels of fit padding: 730 vertical pixels before even allowing space for the route. Android's native map implementation adds these together. The map now measures the actual search and route panels, accounts for them once, and adds only a small margin. Insets are bounded on small/landscape layouts so they cannot consume the entire native map.

Selecting a search result focuses that destination at street level while cycling directions load. The loaded route then fits tightly into the remaining map area. Clearing/editing the search and normal GPS updates preserve the current camera rather than resetting it to the original wider region. An explicit recenter still works, and orientation changes refit the route. Camera operations wait for both native map readiness and layout.

Validation: TypeScript passed; all 41 tests in the routing service, map camera and navigation card suites passed. New checks cover Google Maps bicycle-mode handoff from the actual navigation button, car-endpoint rejection, selection while a route loads, camera preservation, and small/rotated viewports. Native camera appearance and actual Google Maps behavior still need phone verification; no phone was installed, reset or operated for this update.

## Updated Android files

| Purpose | File | Result |
|---|---|---|
| Direct phone testing | [`MATRIX2-Preview-1.0.0-bike-routes.apk`](../../artifacts/MATRIX2-Preview-1.0.0-bike-routes.apk) | Separate Preview package; release build succeeded; signature and 16 KB ZIP alignment passed |
| Play candidate | [`MATRIX2-1.0.0-bike-routes.aab`](../../artifacts/MATRIX2-1.0.0-bike-routes.aab) | Local production release build succeeded; signature and bundletool validation passed |

Both are version `1.0.0`, code `3`, target SDK `36`, signed with the existing upload key. Their archive manifests, permissions and all 64-bit native load-segment alignments passed inspection. The updated Bike navigation label is present in each compiled JavaScript bundle. No administrative Supabase key or private signing file was detected. Detailed inspection reports and build logs are beside the artifacts.

These files supersede the original overnight builds for this map update. The original artifacts and their checksums in `OVERNIGHT_REPORT.md` are preserved; the earlier EAS bundle does not contain these subsequent app changes. Neither updated file has been installed on a phone, submitted to Play or publicly published by this work.

SHA-256:

```text
1e5707c28f62df1b8394a336413c29e87d47419e9229b3c2b129a8192a44d81e  MATRIX2-Preview-1.0.0-bike-routes.apk
11763b6274d3f095a3364f413d716b43296b8fedf55df801652bd35400201ea5  MATRIX2-1.0.0-bike-routes.aab
```

To reproduce named artifacts without overwriting earlier ones:

```powershell
npm run android:preview-prepare
node scripts/build-local-android.cjs --preview --artifact-name MATRIX2-Preview-1.0.0-bike-routes.apk
npm run android:prepare-local
node scripts/build-local-android.cjs --bundle --artifact-name MATRIX2-1.0.0-bike-routes.aab
```
