# Open, simulate, build, and program the TE0725

Use **Vivado's Tcl Console** for the Tcl commands below, not PowerShell, CMD, or the standalone `xsim%` prompt.

This package targets your TE0725-04-72I-1-B on the carrier and initially programs RAM only; it does not erase or overwrite startup flash.

1. Extract the ZIP so that `C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/create_project.tcl` exists directly at that path, without a second nested copy of the package folder.

2. Open Vivado 2025.2 and select the **Tcl Console** tab.

3. Close an existing project, if one is open, with this command.

   ```tcl
   if {[current_project -quiet] ne ""} {close_project}
   ```

4. Create or reopen this project's files with this command.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/create_project.tcl}
   ```

5. Confirm that the following commands print `xc7a100tcsg324-2`, `te0725_top`, and `te0725_tb`, respectively.

   ```tcl
   get_property PART [current_project]
   get_property TOP [get_filesets sources_1]
   get_property TOP [get_filesets sim_1]
   ```

6. Run the core regression and wait for `TE0725_SIM_PASS` without an assertion failure.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/run_simulation.tcl}
   ```

7. Run the 50 ms simulated 2–3 V, 60 Hz input test and wait for `TE0725_60HZ_SIM_PASS`.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/run_60hz_simulation.tcl}
   ```

8. Stop here if either simulation reports an error, because analysis/static elaboration alone does not establish correct runtime behavior.

9. Close simulation and build the bitstream, waiting for `TE0725_FASTEN_BUILD_PASS` before continuing.

   ```tcl
   close_sim
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/build_bitstream.tcl}
   ```

10. Keep the matrix power stage de-energized for the initial pin/timing check, power the carrier through its established 12 V input that regulates the module supply to 3.3 V, and connect the correctly oriented XMOD and its USB cable.

11. Connect the actual isolated AC-sense signal to carrier `J2_MATRIX_PCB1` pin 1 and its ground to pin 2, confirming a 60 Hz waveform ranging from 2 V to 3 V at that connector.

12. For a logic-only bench test instead, use a 60 Hz sine wave with 1 Vpp amplitude and 2.5 V DC offset, measured at the carrier input with the generator configured for its actual load.

13. Program the TE0725 RAM with this package's matching `.bit` and `.ltx` using this command, which leaves RUN OFF.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/program_ram.tcl}
   ```

14. Read status and confirm `EN=0`, `fault=0`, `ready=1`, `ADC_init=1`, `OFF_seen=1`, `run_filtered=0`, `locked=1`, and no growing frame-error count.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/status.tcl}
   ```

15. Capture the analog readings and confirm that `adc_raw` follows the sine wave between approximately 2257 and 3385 counts.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/capture_adc.tcl}
   ```

16. If the waveform pane is empty, click its tab and run this recovery script, then select **Zoom Fit**.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/restore_waveform.tcl}
   ```

17. With the power stage still de-energized for this first output check, request RUN using this command, which asserts EN before the 10 ms PWM-start qualification delay.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/start_pwm.tcl}
   ```

18. Capture PWM timing and confirm that `pwm_a` repeats every 1000 samples, `pwm_b` rises 500 samples after `pwm_a`, and successive commutation actions are 50 samples apart.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/capture_pwm.tcl}
   ```

19. Check the physical gate-command outputs on `J1_MATRIX_PCB1` pins 1–8 and EN on pin 10 against the mapping in `PINOUT.md`, using pin 12 as the carrier logic-ground reference.

20. Stop PWM before ending the test with this command and confirm that the console reports EN LOW.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/stop_pwm.tcl}
   ```

21. If a fault occurs, correct its cause and run this reset command, which leaves RUN OFF and requires a fresh start command.

   ```tcl
   source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/reset_fault.tcl}
   ```

22. Run the stop command before closing Vivado or disconnecting XMOD, because disconnecting JTAG does not automatically stop an already-running FPGA design.

## Reopening after closing Vivado

1. Open Vivado and run the `create_project.tcl` command from step 4.

2. Run `program_ram.tcl` from step 13 to deliberately reload this image with RUN OFF, without rebuilding unchanged sources.

3. Repeat the status and ADC checks before running `start_pwm.tcl`.

## Reading the captures

The ADC capture records completed frames rather than every FPGA clock, so adjacent records normally differ by 50 µs in `time_us`, and one 60 Hz input cycle is approximately 333.3 ADC records.

The PWM/SPI captures record every FPGA clock, so each horizontal index represents 10 ns, a 100 kHz period occupies 1000 indices, and a 500 ns step occupies 50 indices.

`data_valid` and `frame_error` are pulses, so a cursor between completed frames can show both LOW; use the recorded pulse and the cumulative `frame_errors` counter to interpret an ADC test.

ILA samples show FPGA logic, not voltage measured at a header or a MOSFET gate, so the physical output check in step 19 remains necessary.

Do not use `display_hw_ila_data -reset`; the recovery script avoids the option that previously closed your Vivado session.

## Optional SPI capture

With the ADC test running, this captures one CS_N-low interval and its SCLK/SDO activity without enabling PWM:

```tcl
source {C:/FPGA/Capstone_TE0725_500ns_2V3V_FastEN/scripts/capture_spi.tcl}
```

## Optional standalone regression

From **PowerShell**, after checking `TE_VIVADO` in the batch file matches your installation:

```powershell
& 'C:\FPGA\Capstone_TE0725_500ns_2V3V_FastEN\scripts\run_standalone.cmd'
```

This runs the commutation-cell test and both integration tests, and prints `TE0725_ALL_SIMULATIONS_PASS` only after all three finish successfully.

## Scope of this test

Passing these tests validates the FPGA's digital behavior for the modeled inputs; it does not validate power-stage commutation during real zero crossings, driver delay, transformer behavior, fault-current interruption, or output-voltage regulation.
