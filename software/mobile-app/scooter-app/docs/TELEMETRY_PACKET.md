# ESP32 motor telemetry v4.2 / v4.3

The app supports v4.2 clear-only and the matched v4.3 ESP/motor recovery protocol.
Firmware is unchanged. The v4.3 source contract is retained in firmware-v4.3-app-contract.txt.
BLE name: ESP32_MATRIX2. NUS service: 6E400001-B5A3-F393-E0A9-E50E24DCCA9E.
App writes characteristic 6E400002-B5A3-F393-E0A9-E50E24DCCA9E and receives
notifications on 6E400003-B5A3-F393-E0A9-E50E24DCCA9E.

## Packet handling

Notifications are byte fragments, normally 20 bytes. The receiver retains bytes
until LF, decodes a complete UTF-8 line, then distinguishes telemetry from reset
queue replies. It supports multiple lines per notification, CRLF, partial lines,
and overflow recovery. Disconnect clears incomplete input.

Required telemetry keys are ts_ms, wheel_speed_mph, motor_vm_v, battery_percent.
All readings except ts_ms may be null: null remains unavailable, never zero.
Motor, throttle, reset, fault snapshot, firmware identity and last-fault fields
are typed and retained. Nullable local ADC and GNSS fields remain supported.
brake_active=null is unavailable; UART traffic is never used as brake input.

The battery percentage is forwarded from MCU UART telemetry. Its source is
identified by `battery_estimate_demo`, not by guessing from the voltage. When
true it is the firmware's 30-42 V bench estimate; when false, and the motor is
not simulated, the app labels it MCU-reported state of charge. A missing/null
source flag is unconfirmed. Simulated telemetry is labeled separately. The app
does not calculate a replacement SOC.
Throttle requests 0-2 A sampled phase-current magnitude, not speed; no FOC.
WAIT_TORQUE displays "Increase throttle or return to idle".

## Freshness

motor_link_ok=false or reported UART age above 1000 ms makes motor readings/state/error
unknown immediately. Valid received samples remain visible between ordinary BLE
updates; 3000 ms without a validated packet clears them, including when no first
packet arrives. Motor commands independently add elapsed phone receipt time to
the last reported UART age and retain the stricter 1000 ms eligibility deadline.
Freshness is checked every 250 ms without broadcasting an unchanged clock value.
GNSS is independent of motor-link freshness. Last fault codes, ESP timestamp,
receipt time and snapshot remain visible separately, including across disconnect
within the current app session. Communication loss does not imply a stopped motor.

## v4.3 clear fault and enable

Diagnostics offers Clear fault & enable only when v4.3 capability fields are
present in telemetry. It sends exactly {"cmd":"motor_clear_fault_and_enable"}
plus one LF, in <=20-byte writes. Firmware owns both stages; the app never sends
a separate ENABLE command. Clear-only remains the Diagnostics action for v4.2.
The BLE screen has no command controls. Both actions require an explicit tap.

The app follows motor_operation_* fields using esp_boot_id and operation ID.
Queue acceptance and legacy reset_state=cleared do not complete recovery.
Success requires overall enable/succeeded, clear result 1, enable result 7,
matching enable request ID, fresh motor link and actual motor_throttle_enabled=true.
Partial clear success, enable refusals, unknown outcomes and cancellations retain
the firmware reason. Historical operation results do not set current throttle
status: the card uses the fresh MCU enabled flag independently of speed/running.

The six-second recovery deadline shows unknown and sends one read-only STATUS?
query when connected. It never resends the action. Duplicate taps remain locked
while pending or uncertain. Boot changes, motor reboot/counter regression, operation
replacement and disconnect cancel tracking. Cancellation is not STOP and cannot
prove that an already transmitted enable did not arm the throttle.

Release throttle to idle before the action. Successful arming requires deliberate
subsequent throttle movement to request torque. Firmware prerequisites remain
unchanged. The supplied archive describes offline builds and no hardware flashing;
this app update neither flashes firmware nor claims hardware validation.

## Legacy deliberate clear fault

Only a user action sends {"cmd":"motor_clear_fault"} followed by one LF byte.
The command is split into at most 20-byte writes, preferring write-with-response
when advertised. Each native write has a four-second timeout and transaction
cancellation; BLE acknowledgement still does not mean MCU success. Failures show
the fragment, write mode, native message and error codes. A failed write is never
retried through a second write mode.
The legacy console fault-clear alias uses the same guarded action. Unsupported
standalone mode/START/throttle/Enable commands are blocked; obsolete mode presets are removed.
Ride recording controls only record telemetry and do not start the motor.

The controller snapshots reset_request_id and waits for a newer ID and terminal
reset_state. Queue acceptance is only ESP acceptance. Duplicate taps stay locked
while waiting. A 15-second app wait exits pending and shows No response with an explicit
Reconnect scooter action. New clear requests stay locked until a terminal
response or disconnect. Late acknowledgements still resolve the outcome; no
additional request is sent. An unsolicited operation is displayed as controller
activity rather than being adopted as a local button press. The ESP owns
UART retries. Reboot/cancellation and disconnect cancel the pending action.
User-triggered recovery disconnects with a four-second deadline, then starts a
new connection. A native disconnect timeout stops recovery and asks the user to
toggle Bluetooth. Old connection callbacks and writes are invalidated immediately.
Reconnect, resume, telemetry updates and failures never replay the command.

Results 0-6 are explained in the UI. Result 4 is expected with VM off, even at
0.5 V. Successful clear leaves the motor stopped; local GUI Enable is deliberate.

## Persistence and validation

Apply supabase/migrations/20261015120000_v42_nullable_telemetry.sql after prior migrations
before uploading nullable v4.2/v4.3 packets. No new cloud migration is needed for
v4.3 operation fields, which are retained in the JSON packet payload. It allows null core readings and excludes
unavailable motor readings from cloud aggregates. Raw packets remain retained;
local summaries also exclude unavailable readings independently by sensor.

Automated coverage includes fragmentation/LF/UTF-8, null values, both fault sources,
WAIT_TORQUE, all terminal reset states, queue replies, duplicate taps, exact command
bytes, no write retry, disconnect/reconnect, reboot, UART age, BLE receive timeout,
last-fault display and existing GNSS tests. Run npm test -- --runInBand and
npx tsc --noEmit.

No physical phone or powered motor validation was performed for this app change.
Motor/ESP bidirectional UART was reported tested with VM off. Powered behavior,
phone rendering, BLE delivery and local GUI Enable need separate hardware validation.
