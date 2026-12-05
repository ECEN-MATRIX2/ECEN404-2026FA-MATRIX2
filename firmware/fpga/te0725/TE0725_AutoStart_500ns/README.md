# TE0725 automatic start, 100 kHz, 500 ns commutation

Separate package for TE0725-04-72I-1-B (`xc7a100tcsg324-2`) and the verified carrier with ADS7042, 1 kΩ/10 kΩ input divider, and eight independent gate-control outputs.

This replaces the VIO RUN requirement with automatic input qualification; no laptop, XMOD, switch, or start command is needed after a successful flash and cold boot.

## Behavior

| Condition after FPGA configuration | Green D2 | Red D3 | EN / gates |
|---|---|---|---|
| Waiting for ADC and valid input | Blinks 1 Hz | Off | EN low; gates low |
| Qualified input, running | Solid on | Off | EN high; PWM active |
| Latched fault | Off | On | EN low; gates low |
| Debug STOP held | Blinks 1 Hz | Off unless faulted | EN low; gates low after controlled park |

Red D3 is connected to DONE rather than an ordinary GPIO; STARTUPE2 controls it after end-of-startup, so it also normally lights during configuration or if configuration fails.

The red LED behavior must be checked on the actual module before relying on it; DONE can read low in Hardware Manager during a user fault without meaning that the design disappeared.

The unrelated power LED is not a fault indicator.

Automatic startup requires:

- 100 ms ADC settling and initialization after the user design starts.
- Valid ADC frames with samples no more than 250 µs apart.
- Carrier input approximately 1.90–3.10 V, centered around 2.5 V.
- Alternating qualified midpoint crossings with half-periods approximately corresponding to 55–65 Hz.
- Each low half reaching ≤2.25 V and each high half reaching ≥2.75 V.
- Eight consecutive complete qualifying half-cycles (about four cycles), after discarding the initial partial half-cycle.

A proper 2–3 V, 60 Hz sine qualifies in roughly 0.18–0.20 seconds after configuration; flash configuration itself adds time.

These are range, timing, and excursion checks, not a test of sine-wave purity or power-stage operation.

Absent or DC input at startup waits with green blinking; after qualification, a lost/invalid input latches a fault.

ADC framing errors, ADC timeout, invalid input range/frequency/amplitude, MMCM lock loss, and existing controller faults shut down outputs and remain latched until power cycle or deliberate debug reset.

There is **no automatic retry after a fault**, even when the input returns.

This retains the working controller's 100 kHz period, **25% request duty (2.5 µs HIGH)**, 5 µs A/B offset, and 500 ns between four-step commutation actions; individual MOSFET gate widths differ because of the sequence.

This design has no measured overcurrent, temperature, or gate-driver fault feedback; green means the implemented checks passed and EN is active, not that the complete converter is safe or fault-free.

The FPGA cannot control its pins before configuration completes; the external gate-driver EN must already be held inactive by the hardware during configuration and loss of FPGA power.

## Build, RAM test, and flash — Vivado GUI Tcl Console

Do the first tests with the matrix power stage and PWM/EN wiring disconnected; the new image automatically starts when its input qualifies.

1. Extract the ZIP into `C:/FPGA` so the script path is exactly `C:/FPGA/TE0725_AutoStart_500ns/scripts/create_project.tcl`.
2. With power off, keep the matrix power stage disconnected and connect XMOD in its already-verified orientation.
3. Power the carrier through its verified 12 V input and connect XMOD USB to the laptop, remembering that the daughtercard itself requires 3.3 V from the carrier.
4. Leave the waveform-generator output off initially.
5. Open Vivado 2025.2 and select the **Tcl Console** on the home screen.
6. Close any different project before opening this package.

```tcl
if {[current_project -quiet] ne ""} {close_project}
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/create_project.tcl}
```

7. Confirm that the console reports synthesis top `te0725_top`, simulation top `te0725_auto_tb`, and device `xc7a100tcsg324-2`.

```tcl
get_property PART [current_project]
get_property TOP [get_filesets sources_1]
get_property TOP [get_filesets sim_1]
```

8. Run the commutation, input-guard, and full automatic-start simulations.

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/run_simulation.tcl}
```

9. Continue only after `TE0725_AUTOSTART_ALL_SIMULATIONS_PASS` appears without a fatal error.
10. Build the bitstream, debug probes, and 32 MB SPIx1 MCS image.

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/build_bitstream.tcl}
```

11. Continue only after `TE0725_AUTOSTART_BUILD_PASS`, which requires successful implementation, nonnegative setup/hold slack, and no DRC errors.
12. Program FPGA RAM for the disconnected bench test.

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/program_ram.tcl}
```

13. With no analog test signal, confirm green blinks and EN stays low.
14. Set the waveform generator to **sine, 60 Hz, 1.00 Vpp, +2.50 V offset, High-Z load setting**, and connect it to carrier `J2_MATRIX_PCB1` pin 1 with return to pin 2.
15. Enable the waveform-generator output and verify with the oscilloscope that the actual carrier input spans 2.0–3.0 V while the power stage remains disconnected.
16. Confirm green becomes solid and EN/PWM start automatically, then read status.

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/status.tcl}
```

Expected: `EN=1 fault=0 input_ready=1 auto_run=1 locked=1`, `Reason=0x00`, and frame errors remaining zero.

17. While the power stage remains disconnected, turn the generator output off and confirm red lights, green goes out, and EN plus all eight gate outputs fall low.
18. Turn the generator output back on and confirm the fault remains latched and PWM does not restart.
19. Reset the fault with the valid signal present, noting that this deliberate debug reset holds STOP until released.

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/reset_fault.tcl}
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/start_pwm.tcl}
```

20. Confirm normal operation resumes, then stop before programming flash.

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/stop_pwm.tcl}
```

21. Program the startup flash while keeping carrier power and XMOD USB connected.

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/program_flash.tcl}
```

22. Wait for `TE0725_AUTOSTART_FLASH_VERIFIED`, which is printed only after erase, blank check, programming, and verification complete.
23. Turn the generator off, switch carrier power off, and unplug XMOD USB before physically removing XMOD.
24. Keep the module in its normal Master-SPI boot setting and leave any JTAG-only boot jumper unfitted.
25. Restore carrier power with the matrix power stage still disconnected and confirm green blinks after flash configuration finishes.
26. Apply the verified 2–3 V, 60 Hz test signal and confirm green becomes solid and 100 kHz PWM starts without XMOD or a Tcl command.
27. Repeat the missing-input fault test without XMOD and confirm that a power cycle is required to recover standalone operation after correcting the cause.
28. Turn all supplies off before replacing the test input with the matrix board's actual isolated sensing signal and reconnecting PWM/EN wiring.

No additional erase-only script is needed; `program_flash.tcl` overwrites and verifies the startup-image region of the S25FL256S flash.

The flash programming helper remains in RAM after programming; use the power cycle above to boot the new application.

## Debug commands after reconnecting XMOD

Connect or remove XMOD only with both carrier power and USB power off; the debug STOP does not survive a cold boot.

Attach the matching probes without reprogramming the running FPGA:

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/connect_hardware.tcl}
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/status.tcl}
```

Stop and resume:

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/stop_pwm.tcl}
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/start_pwm.tcl}
```

Capture 4096 ADC samples or 4096 fabric clocks:

```tcl
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/capture_adc.tcl}
source {C:/FPGA/TE0725_AutoStart_500ns/scripts/capture_pwm.tcl}
```

Saved CSV/ILA captures are in `captures`; never use `display_hw_ila_data -reset` on this Vivado installation.

## Carrier output header

Use the carrier header reference and pin-1 marker, not an assumed visual orientation.

| J1_MATRIX_PCB1 pin | Function | FPGA package pin |
|---|---|---|
| 1 | SA2 | G2 |
| 2 | SA1 | H2 |
| 3 | SB2 | F3 |
| 4 | SB1 | F4 |
| 5 | SC2 | D3 |
| 6 | SC1 | E3 |
| 7 | SD2 | J3 |
| 8 | SD1 | J2 |
| 9 | Carrier 3.3 V rail | Supply, not PWM |
| 10 | EN | H1 |
| 11 | 12V_SAFE rail | Supply, not FPGA I/O |
| 12 | GND | Ground |

For output-only bench measurements, use a correctly matched 10× probe referenced to carrier logic GND; keep probe ground leads and jumper extensions short.

## Fault reason bits

| Mask | Meaning |
|---|---|
| 0x01 | ADC frame error |
| 0x02 | ADC sample timeout |
| 0x04 | Input outside configured voltage window after qualification |
| 0x08 | Missing or mistimed midpoint crossing |
| 0x10 | Insufficient half-cycle amplitude |
| 0x20 | Clock lock lost after initial lock |
| 0x40 | Existing controller protection latched |

Multiple bits may be present; `status.tcl` prints their names.

## References

- [Trenz TE0725 TRM](https://wiki.trenz-electronic.de/display/PD/TE0725%2BTRM) and local SCH-TE0725-04 schematic for LED, flash, clock, and boot wiring.
- [AMD STARTUPE2](https://docs.amd.com/r/2022.2-English/ug953-vivado-7series-libraries/STARTUPE2) for user control of DONE after startup.
- [AMD program_hw_cfgmem](https://docs.amd.com/r/2022.1-English/ug835-vivado-tcl-commands/program_hw_cfgmem) for configuration-memory erase/program/verify operations.

See `VALIDATION.md` for the actual validation performed and remaining hardware checks.
