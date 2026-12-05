# Validation record — 2026-10-29

This is a source port with **partial local validation**, not a hardware-qualified image.

| Check | Result |
|---|---|
| Vivado 2025.2 HDL analysis of all six RTL modules and four testbench/model files | Passed |
| `te0725_tb` static elaboration and simulation data-flow analysis | Passed |
| `te0725_60hz_tb` static elaboration and simulation data-flow analysis | Passed |
| Static source/netlist and Tcl command-harness audit | 53 checks passed; includes header routing, original-reader/cell identity, and top selection on create/reopen |
| Runtime behavioral simulation | Blocked before execution by local XSim generated-C compilation failure |
| Synthesis, place/route, timing closure, DRC and new bitstream generation | Not completed; local Vivado Tcl application loading failed |
| Physical header voltages, gate timing, live power-stage operation | Not performed |

`checks/` contains the HDL-analysis and static-elaboration logs, including the failures; no successful runtime simulation is implied by those logs.

The local XSim error was `[XSIM 43-3409] Failed to compile generated C file ...xsim_1.c`, followed by `[XSIM 43-3915]`, after static elaboration completed.

The separate build attempt failed during Vivado startup/project setup with `tclapp::load_apps` / `[Common 17-39]` and `[Common 17-69]`; no complete new bitstream was produced.

The GUI fallback was unavailable because computer-use app approval timed out; no hardware was programmed and no RUN command was sent.

## Regression coverage included, awaiting runtime execution

- Real serial-reader logic with an independent ADS7042 timing model and delayed SDO.
- Boot inhibition when RUN is already HIGH and stable-OFF rearming.
- FastEN before ON debounce, with gate commands held LOW while ADC initialization is unavailable.
- 10 µs PWM period, 2.5 µs request widths, and 5 µs A/B request separation.
- Positive/negative commutation sequences and 500 ns spacing on both legs.
- Polarity qualification and hysteresis.
- Controlled stop, latched frame errors, stale-sample timeout, and low/high rail faults.
- Reset and clock-lock-loss output masking and recovery requiring RUN OFF.
- A 50 ms 2–3 V, 60 Hz connector-input test with the actual divider ratio, 20 kSPS sampling and full 10 ms debounce defaults.
- Existing standalone commutation-cell test covering all four sequences and latched polarity/target behavior.

The tests model digital interfaces and controls; analog filtering, op-amp behavior, ADC noise, gate-driver propagation and the power circuit are outside the model.

## Required next results

Run the instructions in `START_HERE.md` and require `TE0725_SIM_PASS`, `TE0725_60HZ_SIM_PASS`, and `TE0725_FASTEN_BUILD_PASS` before using the new bitstream.

The build script checks setup/hold timing and error-level DRC before exporting `.bit`/`.ltx` and its `BUILD_OK.txt` marker; the RAM-programming script requires those artifacts and never starts PWM automatically.

Keep source and build artifacts together and rebuild after changing RTL or constraints; a previous `BUILD_OK.txt` does not certify later edits.
