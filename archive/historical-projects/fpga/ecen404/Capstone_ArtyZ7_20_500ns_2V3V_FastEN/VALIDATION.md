# Validation status

Prepared 2026-10-27.

## Completed

- Vivado 2025.2 xvlog analyzed all five RTL source files successfully.
- Vivado 2025.2 xvlog --sv analyzed all three SystemVerilog testbenches successfully.
- The XDC pin assignments are byte-for-byte unchanged from the existing 500 ns package.
- The RTL changes are limited to the midpoint default, top-level early enable logic, and explanatory comments; the commutation-cell implementation and PWM timing parameters are unchanged.
- Package contents and SHA-256 checksums were checked after ZIP creation.

HDL analysis is not a completed functional simulation or a timing signoff.

## Not completed

Full simulation was attempted but XSim could not compile its generated C wrapper with the installed MinGW runtime (XSIM 43-3409/43-3915); the runtime executable also failed with a Windows Illegal System DLL Relocation error.

Bitstream generation was attempted but Vivado failed while creating the project with Common 17-354, Could not open 'C' for writing, followed by tclapp::load_apps failure; synthesis and implementation therefore did not complete.

The package includes the analysis logs and concise failed-attempt logs, contains no prebuilt bitstream, and makes no claim that functional tests or implementation passed. No hardware was programmed during this update. Run the supplied tests and build in the working Vivado environment before programming.

## Supplied regression tests

- arty_z7_tb.sv: real clock/XADC models, initial SW0-high inhibit, early EN before ON debounce, gates held zero during ADC initialization wait, 2.5 V polarity threshold, 500 ns four-step sequences, 100 kHz request periods, 2.5 us HIGH duration, 5 us phase offset, controlled stop, reset override, ADC timeout and rail-fault overrides.
- commutation_cell_tb.sv: existing four-sequence commutation checks.
- arty_60hz_tb.sv: 20 ms of a 2-3 V, 60 Hz analog input model, midpoint polarity reversals, expected ADC span, 100 kHz repetition, controlled stop and clock-loss override.

The integration tests shorten the switch debounce to 20 clock cycles to reduce runtime; the hardware default remains 1,000,000 clock cycles (10 ms).

Digital simulation does not verify gate-driver polarity, propagation delay, physical power-stage wiring, current commutation or protection of an energized converter. Existing design limitations, including no measured current feedback and unconstrained external output delays, remain.
