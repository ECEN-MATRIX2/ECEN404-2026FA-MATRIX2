# Verification status - 2026-10-21

This is a source release, not a fully simulated or implemented FPGA release.
No prebuilt .bit is included, and no previous bitstream is a valid substitute.

Completed: archive hash checks, unchanged-file byte comparisons, exact functional
diff review, timing-parameter arithmetic and guard checks, Vivado RTL/testbench
parsing and static elaboration. See static_checks.txt and rtl_changes.diff.

Blocked: XSim failed to compile its generated C (XSIM 43-3409 / 43-3915), before
running the behavioral tests. Vivado failed at TclStore initialization with
Could not open 'C' for writing / tclapp::load_apps failed, before synthesis.
Actual attempt logs are included. No simulation PASS, timing closure, DRC pass
or hardware measurements are claimed for this 500 ns variant.

Supplied tests check all four table sequences, 500 ns holds, latched polarity,
queued target changes, both legs' gate-state vectors, 10 us PWM periods,
2.5 us request widths, 5 us phase offsets, arming, controlled stop, reset and
ADC timeout/rail faults. Integration test is intended to finish at 430 us.
The longer stop allowance reflects up to two 2 us sequences before shutdown.
Simulation shortens switch debounce; hardware debounce remains 10 ms.

No physical board, driver or MOSFET testing was performed. Four-step sequencing
intentionally permits selected simultaneous gate commands; it is not an all-off
dead-time scheme. 500 ns does not guarantee no shoot-through or establish safe
operation with incorrect gate mapping, shared gate drives or incorrect polarity.
