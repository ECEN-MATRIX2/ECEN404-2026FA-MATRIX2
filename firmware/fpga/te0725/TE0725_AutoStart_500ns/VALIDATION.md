# Validation performed — 2026-11-09

This package contains source code and Vivado scripts, not prebuilt or hardware-verified programming images.

## Passed

| Check | Result |
|---|---|
| Commutation unit simulation | 805 checks covering the four direction/polarity sequences, 500 ns steps, polarity latching, and pending requests |
| Input qualification unit simulation | 11 scenarios covering absent/DC/out-of-range/incorrect-frequency startup, eight complete qualifying half-cycles, range/frequency/amplitude/framing/stale-data faults, and latched shutdown |
| Full controller/ADC integration simulation | Passed at 317.254771 ms simulated time; 6,337 ADC sample comparisons, 2,078 PWM period checks, 4,159 width checks, 2,079 phase checks, and 8,319 four-step sequence checks across both polarities |
| Integration fault scenarios | Automatic qualification/start, debug controlled stop/resume, framing fault, input removal, no restart on signal recovery, reset while STOP is held, and clock-lock-loss shutdown/latching |
| Verilator core lint | Completed without errors; width-extension warnings remain for integer parameters/counters in inherited and new RTL |
| Tcl syntax/control-flow tests | Tcl 8.6 mocked hardware calls exercised RAM programming, stop/start/reset, duplicate flash-part entries, erase/blank-check/program/verify sequencing, unsigned firmware-ID parsing, and rejection of edited images |
| Baseline comparison | ADC reader, commutation cell, controller, and clock module match the working `C:/FPGA/TE0725_SDO_Timing` files byte for byte |
| Primitive connections | STARTUPE2, MMCME2_BASE, IBUF, and BUFG named connections match the installed AMD library definitions |

The integration model uses the real 100 MHz clock, 60 Hz sine, eight-half-cycle qualification, 5 MHz ADC clock, 20 kSPS conversion interval, and 130 ns trailing-zero delay; only the 100 ms power-up ADC settling delay is shortened to 100 cycles in the testbench.

The retained PWM requests are 100 kHz with 2.5 µs HIGH time, a 5 µs A/B offset, and 500 ns between commutation actions; physical gate pulse widths depend on the commutation sequence.

Logs are provided in `validation_logs`.

## Tool limitations

Vivado 2025.2 parsed the RTL/testbench and completed static elaboration of the integration simulation, but its generated-C compiler failed to launch in this automation environment, preventing an XSIM runtime result here.

Behavioral tests were instead executed successfully using Icarus/vvp from the official YosysHQ OSS CAD Suite Windows build; the Icarus compiler wrote executable simulation files but then returned a Windows access-violation exit code, while the vvp simulation runs completed normally with the explicit PASS markers above.

The included `run_simulation.tcl` reruns all three testbenches in the user's Vivado GUI and requires each testbench's `test_passed` flag before permitting a build.

The Tcl tests use mocked hardware objects and do not establish that Vivado has programmed or verified any physical device.

## Not yet performed

- Full Vivado synthesis, implementation, post-route timing closure, bitstream generation, and MCS generation for this new package.
- RAM programming, flash programming, standalone boot, or physical output measurements for the new package.
- Actual green/red LED behavior on the module, particularly the red DONE LED controlled through STARTUPE2.
- Power-stage protection or switching validation under load.

Follow the README to build, RAM-test, verify both LEDs and EN shutdown, flash, and cold-boot with the power stage disconnected before integrating the automatic-start controller.

Green indicates qualified sensing and active EN; this design does not measure converter overcurrent, temperature, or gate-driver fault outputs.

