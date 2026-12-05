# Validation record — 2026-10-22

This is a **source release**, not a prebuilt or hardware-certified image.

## Checks completed

- Reviewed the user's carrier schematic and PCB pad nets for the ADC, analog front end, supplies, and module connectors; the pad/net comparison found no mismatches in the extracted board comparison.
- Matched SCLK = V9, SDO = U9, CS_N = N6, oscillator = P17, and D2 = M16 against the exact TE0725-04-72I-1-B module schematic.
- Confirmed distinct package assignments for all 14 top-level I/O bits.
- Vivado 2025.2 `xvlog` accepted `adc_bench_reader.v`, `adc_test_core.v`, `te0725_adc_test.v`, `ads7042_model.sv`, and `adc_test_tb.sv` without reported syntax errors; the successful log is included in `validation/xvlog.log`.
- `xelab` completed static elaboration and simulation data-flow analysis of the core/testbench before failing at simulation executable generation; the full log is included in `validation/xelab_attempt.log`.
- Checked Tcl/XDC command completeness with Tcl 8.6 and verified configured ILA property names against the installed Vivado 2025.2 ILA 6.2 `component.xml`.
- Exercised Tcl control flow with **mock Vivado objects** for project creation/reopening, simulation launch, build, programming, both captures, missing build files, missing hardware, and synthesis failure; see `validation/offline_checks.json` for the scope and results.
- The build script removes its previous success marker before rebuilding and refuses to mark success after a failed run, failed setup/hold timing, or reported DRC errors; the programming script requires the `.bit`, `.ltx`, and marker.

The mock checks validate Tcl branching/arguments and error handling; they do **not** execute Vivado IP generation, synthesis, place-and-route, JTAG access, or a hardware capture.

## Checks not completed here

- **RTL simulation execution:** XSim failed to compile its generated `xsim_1.c` with `XSIM 43-3409` / `XSIM 43-3915`, so the testbench did not run and no `ADC_TEST_SIM_PASS` is claimed.
- **Full FPGA build:** the local session's Vivado launcher returned `Access is denied` and subsequent launcher-path errors, so no synthesis, implementation, timing closure, or bitstream generation is claimed.
- **Physical hardware:** no FPGA was programmed, no supply or waveform was measured, and the ADC was not electrically tested during authoring.
- **Complete carrier design verification:** schematic-to-pad-net agreement is not a full DRC, assembly inspection, component-value measurement, or signal-integrity/power-integrity review.

There is deliberately **no `.bit`, `.ltx`, `.mcs`, or `BUILD_OK.txt` in this ZIP**. Generate the `.bit` and matching `.ltx` with `scripts/build_bitstream.tcl` in Vivado, and require `TE0725_ADC_BUILD_PASS` before using `scripts/program_ram.tcl`.

## Required user-side confirmation

1. Run the included simulation and look for `ADC_TEST_SIM_PASS` without a fatal/assertion error.
2. Build in Vivado 2025.2 and require `TE0725_ADC_BUILD_PASS`.
3. Confirm the carrier/ADC supply rails before programming.
4. Program the test and capture known DC input levels, followed by the 60 Hz sine wave.
5. Check that valid samples track the measured input, frame errors do not increase, and the sine has the expected amplitude/period using `time_us`.

The LED and a zero frame-error count alone are not sufficient proof: a stuck-low SDO can produce apparently valid zero samples. Use the measured input changes described in `README.md`.
