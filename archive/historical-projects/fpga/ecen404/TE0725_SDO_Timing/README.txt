TE0725 SDO timing diagnostic revision — 2026-11-09

Keep the converter power stage disconnected for this bench test.
This is a candidate timing correction, pending full simulation and board validation.
The original C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN files were not modified.

WHAT CHANGED
The ADC reader samples the synchronized SDO input 60 ns after each SCLK rising
edge instead of on the edge itself. All 12 data positions and all four framing
checks remain. At 5 MHz this leaves 40 ns before the next falling clock edge.
The same 100 kHz requests, 500 ns commutation, 20 kSPS ADC rate, pin mapping,
RUN control, fault latch, range check and ADC timeout remain.

EVIDENCE
Real failed frame: 00 100010111001 10.
Only framing position 15 was high. Synchronized SDO went low 30 ns after that
clock rise; at the new sample time the frame is 00 100010111001 00.
The 12-bit data stays 2233. The later VIO status voltage is a different sample.
This suggests rejection of odd ADC codes, consistent with about 50% rejected
frames. One capture is not proof that all hardware or all ADC words are correct.
The observed trailing-zero delay is a measured behavior, not a datasheet guarantee.

VALIDATION STATUS
Real CSV sampled at old and proposed times: checked, data unchanged.
Vivado 2025.2 HDL compilation/static elaboration: completed for replay test.
Full RTL simulation: NOT RUN successfully in the agent environment; Vivado's
bundled gcc.exe failed to start with an Illegal System DLL Relocation error.
No new bitstream or BUILD_OK stamp is included. Run the simulations below.

VIVADO STEPS AFTER EXTRACTING TO C:/FPGA/TE0725_SDO_Timing
1. Keep the carrier powered and the verified 2..3 V, 60 Hz signal on.
2. In the existing Vivado Tcl Console stop the old design:
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/stop_pwm.tcl}
3. Close the old project (does not remove the configuration from the FPGA):
   close_project
4. Create/open the separate project with both top modules explicitly set:
   source {C:/FPGA/TE0725_SDO_Timing/scripts/create_project.tcl}
5. Run the capture replay and 4096-code timing stress tests:
   source {C:/FPGA/TE0725_SDO_Timing/scripts/run_sdo_timing_simulation.tcl}
   Require TE0725_SDO_TIMING_TESTS_PASS.
6. Run the integrated control/fault regression:
   source {C:/FPGA/TE0725_SDO_Timing/scripts/run_simulation.tcl}
   Require TE0725_SIM_PASS.
7. Run the 60 Hz input regression:
   source {C:/FPGA/TE0725_SDO_Timing/scripts/run_60hz_simulation.tcl}
   Require TE0725_60HZ_SIM_PASS.
8. Close simulation and build:
   close_sim
   source {C:/FPGA/TE0725_SDO_Timing/scripts/build_bitstream.tcl}
   Require TE0725_FASTEN_BUILD_PASS.
9. Program only RAM, loading the matching new .bit and .ltx together:
   source {C:/FPGA/TE0725_SDO_Timing/scripts/program_ram.tcl}
   Expect TE0725_SDO_TIMING_PROGRAMMED and EN=0.
10. Reset with input on, then monitor without requesting RUN:
   source {C:/FPGA/TE0725_SDO_Timing/scripts/reset_fault.tcl}
   after 1000
   source {C:/FPGA/TE0725_SDO_Timing/scripts/status.tcl}
   Require fault=0, frame_errors=0, frames increasing and ADC changing.
11. If errors persist, use THIS version's capture script (it accounts for the
    new sample timing):
   source {C:/FPGA/TE0725_SDO_Timing/scripts/capture_failed_frame.tcl}
12. If initially clean, capture samples and continue checking ADC accuracy at
    known DC inputs before reconnecting the power stage:
   source {C:/FPGA/TE0725_SDO_Timing/scripts/capture_adc.tcl}

Do not bypass a failing simulation or build. Report the actual error.
Do not use display_hw_ila_data -reset; it previously crashed this Vivado session.
