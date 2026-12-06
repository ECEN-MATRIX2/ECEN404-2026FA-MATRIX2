# MCU state of charge: UART → ESP JSON → app

Verified against the existing `NIU_Comms_v4_3.zip` firmware bundle, specifically
the ESP project's `telemetry.h`, `comms_protocol.h`, and
`ESP32_MATRIX2_minimal_reader.ino`. The matching sources in the local MATRIX2
firmware repository use the same SOC conversion. This is source verification;
no serial device was attached for a new live capture.

## Existing wire format

`$NIU2,sequence,uptimeMs,speedCentiMph,socCentiPercent,vmMilliVolts,phaseMilliAmps,busEstimateMilliAmps,flags,motorFault,inputFault,state,ackId,ackResult,faultVmMv,faultPhaseMa*CRC16` followed by LF.

- `socCentiPercent` is an integer from 0 to 10000: **7325 means 73.25%**.
- `SOC_VALID` is flags bit value **2**. An unavailable SOC is `-1` with that bit unset.
- `DEMO_SOC` is flags bit value **256**. A set bit marks the bench estimate.
- `SIMULATED` is flags bit value **512**.
- Firmware validates the frame, bounds and CRC before accepting it. The app
  receives JSON over BLE; it does not parse the MCU's UART frame directly.

## JSON representation already emitted by ESP v4.3

The ESP applies `socCentiPercent / 100.0` exactly once and emits the existing
`battery_percent` key. No `soc_percent` alias or app-side voltage conversion is
needed for this protocol.

Example of the relevant fields in an aggregated ESP packet:

```json
{
  "ts_ms": 123456,
  "wheel_speed_mph": 0,
  "motor_vm_v": 36,
  "battery_percent": 73.25,
  "battery_estimate_demo": false,
  "motor_simulated": false,
  "motor_link_ok": true,
  "motor_rx_age_ms": 0,
  "motor_fw_protocol": "NIU2",
  "esp_revision": "4.3"
}
```

If SOC is invalid or the MCU link is stale, `battery_percent` is **null**, not
zero. The ESP also emits null source metadata when its motor link is stale.
The app accepts fractional percentages and both 0% and 100%; nonnumeric,
negative and above-100 percentages are rejected. Unknown extra JSON fields
remain in the packet payload for forward compatibility.

## App behavior and persistence

- A non-demo, non-simulated reading is labeled **Battery % / Reported by MCU
  over UART** on Dashboard and Battery % in Diagnostics.
- Demo readings keep their explicit bench-estimate label; simulated readings
  and readings with unknown source metadata are identified separately.
- BLE displays both `battery_percent` and `battery_estimate_demo` for inspection.
- Ride capture and the local upload queue retain the percentage, its source
  metadata, and null readings. Local and cloud summaries already aggregate
  `battery_percent` and retain the demo flag; no database migration is required.
- MCU-reported SOC is not inferred from motor VM, and receiving SOC does not
  trigger any motor clear/enable action.

If the upcoming firmware changes the NIU2 serialization, CRC, scaling, validity
flags, or ESP JSON keys, compare a live frame and its forwarded JSON against
this contract before mapping the changed field. There is no live capture of
that upcoming firmware yet.
