# Validation on 2026-10-22

This is a SOURCE project, not a prebuilt programming image.

Completed:
- Verified module part, 100 MHz oscillator/P17 and active-high green D2/M16 against
  Trenz SCH-TE0725-04-72I-1-B, including visual inspection of page 8.
- Verified flash type and the corresponding installed Vivado 2025.2 part entry.
- Checked 200,000,000 cycles / 100,000,000 Hz = 2 seconds per LED state,
  4 seconds per complete blink; a 28-bit counter fits this divider.
- Vivado xvlog parsed both the RTL and SystemVerilog testbench successfully.
- XSim completed static elaboration and simulation data-flow analysis.

Blocked in the local execution environment:
- XSim generated-C compilation failed with XSIM 43-3409 and 43-3915 before the
  behavioral test could run; no simulation PASS is claimed.
- Vivado failed at read_verilog/TclStore initialization with Common 17-354,
  "Could not open 'C' for writing", and tclapp::load_apps errors, before synthesis.
- Consequently, no successful synthesis, placement, routing, timing closure,
  bitstream generation, flash image generation or hardware test is claimed.

See validation/build_attempt.log, xvlog.log and xelab.log for the actual attempts.
Use the supplied build script in your interactive Vivado session; it produces
images/te0725_led_blink.bit and images/te0725_led_blink.mcs only after the build
and its report checks succeed. The source archive intentionally includes neither
a stale image nor an image for a different FPGA.

The behavioral test is accelerated and checks initial LED state, edge spacing,
repeated transitions, the one-cycle parameter boundary and the hardware default.
It does not wait eight seconds of simulated real hardware operation.

No programmer, FPGA, carrier, or external power supply was controlled by this task.
