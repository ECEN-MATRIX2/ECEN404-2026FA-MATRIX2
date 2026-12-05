# Open, simulate, build and program the new Arty code

This package changes the sensing midpoint to 2.5 V and makes EN respond to SW0 ON after the startup OFF check, while retaining reset and fault overrides.

1. Extract the ZIP so that scripts/create_project.tcl is located at C:/FPGA/Capstone_ArtyZ7_20_500ns_2V3V_FastEN/scripts/create_project.tcl.
2. Keep the converter power stage independently disabled while loading and checking this update, and put SW0 OFF.
3. Connect the Arty's J14 PROG/UART USB port to your laptop with JP5 set to USB and JP4 set to JTAG.
4. Open Vivado and enter these commands in its Tcl Console to open the new project.

```tcl
if {[current_project -quiet] ne ""} {close_project}
source {C:/FPGA/Capstone_ArtyZ7_20_500ns_2V3V_FastEN/scripts/create_project.tcl}
```

5. Run these commands and check for project arty_2v3v_fasten, part xc7z020clg400-1 and top arty_z7_top.

```tcl
get_property NAME [current_project]
get_property PART [current_project]
get_property TOP [get_filesets sources_1]
```

6. Run the main simulation from the Vivado Tcl Console.

```tcl
source {C:/FPGA/Capstone_ArtyZ7_20_500ns_2V3V_FastEN/scripts/run_simulation.tcl}
```

7. Check that the simulation finishes at 430 us with a line beginning PASS: Arty clock/XADC integration and no fatal test failure.
8. Run all three supplied simulations, including the 20 ms 60 Hz input test, from a separate PowerShell window using this command.

```powershell
& "C:/FPGA/Capstone_ArtyZ7_20_500ns_2V3V_FastEN/scripts/run_standalone.cmd" --check
```

9. Wait for ALL SIMULATION CHECKS PASSED before proceeding, and retain any error text if the simulator fails.
10. Return to the Vivado Tcl Console, close the simulation and build the bitstream.

```tcl
close_sim
source {C:/FPGA/Capstone_ArtyZ7_20_500ns_2V3V_FastEN/scripts/build_bitstream.tcl}
```

11. Wait for ARTY_2V3V_FASTEN_BUILD_PASS and review the timing and DRC reports in the build folder.
12. Program the new bitstream into RAM using this command with only the Arty programmer connected.

```tcl
source {C:/FPGA/Capstone_ArtyZ7_20_500ns_2V3V_FastEN/scripts/program_ram.tcl}
```

13. Confirm that Hardware Manager reports the xc7z020 device as Programmed, with no ILA expected for this design.
14. Apply the intended isolated 60 Hz signal ranging from 2 V to 3 V to J1 A0 relative to board GND and confirm the voltage there.
15. Press and release BTN0 with SW0 OFF, then leave SW0 OFF for one second.
16. Confirm LD3 is ON and LD1 is OFF, then turn SW0 ON to assert EN on JB1 and light LD0 without the ON debounce delay.
17. Check the eight gate outputs after the normal approximately 10 ms PWM startup delay, using the unchanged pin mapping in README.md.
18. Turn SW0 OFF to request the existing controlled stop and allow approximately 6 us for EN and the gate outputs to go LOW.

If LD1 lights again, the fault is still present and EN stays LOW; the midpoint change alone cannot diagnose that fault. Early EN can be HIGH while all gate outputs are LOW as the controller waits for valid input. A 60 Hz change on LD2 may be too fast to judge by eye.

Keep the USB cable connected for power because this procedure uses RAM only; after power loss, repeat the RAM programming step. Do not press PROG/SRST for a controller reset; use BTN0.

The supplied sources and testbenches passed HDL analysis here, but full simulation and bitstream generation were blocked by local Vivado tool failures; see VALIDATION.md for the exact limitation.
