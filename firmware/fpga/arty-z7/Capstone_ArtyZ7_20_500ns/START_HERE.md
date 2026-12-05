# Simulate and program the Arty Z7-20: 500 ns / 100 kHz

SOURCE PACKAGE: no prebuilt bitstream is included because local tool errors
blocked simulation and implementation. Complete the local tests/build below.
Keep main AC disconnected for these logic checks and leave any unidentified
gate-driver hardware disconnected. No external JTAG adapter or Vitis is needed.

1. Extract Capstone_ArtyZ7_20_500ns.zip into C:\FPGA so START_HERE.md is directly inside C:\FPGA\Capstone_ArtyZ7_20_500ns, without an extra nested folder.

2. Open Vivado 2025.2 and use its main Tcl Console to close the previous project:

```tcl
if {[current_project -quiet] ne ""} {close_project}
```

3. Open or create this project's source files with:

```tcl
source {C:/FPGA/Capstone_ArtyZ7_20_500ns/scripts/create_project.tcl}
```

4. Confirm the following commands report xc7z020clg400-1 and arty_z7_top:

```tcl
get_property PART [current_project]
get_property TOP [get_filesets sources_1]
```

5. Run the two simulation tests from PowerShell and wait for ALL SIMULATION CHECKS PASSED:

```powershell
& "C:\FPGA\Capstone_ArtyZ7_20_500ns\scripts\run_standalone.cmd" --check
```

6. If a compiler error, fatal assertion or missing PASS appears, resolve it before proceeding on the assumption that the new design passed.

7. Open the waveform simulator using this PowerShell command or by double-clicking run_standalone.cmd in File Explorer:

```powershell
& "C:\FPGA\Capstone_ArtyZ7_20_500ns\scripts\run_standalone.cmd"
```

8. After the automatic run finishes at 430 us, look for PASS: Arty clock/XADC integration in the simulator console.

9. Use Zoom Fit, then view 50-80 us for positive-polarity switching or 130-150 us for negative-polarity switching.

10. Zoom to a 3-5 us window around staggered gate edges and use cursors to check 500 ns between consecutive actions, then zoom out to observe the 10 us repetition period.

11. Close the standalone simulator and build this version in the main Vivado Tcl Console:

```tcl
source {C:/FPGA/Capstone_ArtyZ7_20_500ns/scripts/build_bitstream.tcl}
```

12. Wait for synthesis and implementation to finish and check build/timing_summary.txt for nonnegative setup/hold slack and build/drc.txt for DRC errors before programming.

13. With USB disconnected, set JP4 to JTAG, JP5 to USB, leave JP1 CK_RST open and leave JP2 open.

14. Set SW0 OFF and connect a known-good USB data cable from the computer to PROG/UART Micro-USB J14, not USB HOST.

15. Use the main Vivado Tcl Console to connect and select the Arty:

```tcl
open_hw_manager
connect_hw_server
open_hw_target
set arty_device [get_hw_devices xc7z020*]
if {[llength $arty_device] != 1} {
    error "Expected exactly one Arty Z7-20 device."
}
current_hw_device $arty_device
refresh_hw_device $arty_device
```

16. Program the newly generated 500 ns bitstream using:

```tcl
set bitfile {C:/FPGA/Capstone_ArtyZ7_20_500ns/build/capstone_arty_z7_20_500ns.runs/impl_1/arty_z7_top.bit}
if {![file exists $bitfile]} {
    error "Bitstream missing; complete the build first."
}
set_property PROGRAM.FILE $bitfile $arty_device
set_property PROBES.FILE {} $arty_device
program_hw_devices $arty_device
```

17. With the generator output initially OFF, configure sine, 60 Hz, 1 Vpp, +1.65 V offset and High-Z, then verify approximately 1.15-2.15 V on a DC-coupled high-impedance scope input.

18. Turn the generator OFF while connecting its signal to A0 and its return to regular Arty GND, then turn it ON with the Arty powered.

19. Leave XGND, XVREF, VP and VN unconnected for this A0 test.

20. With SW0 OFF, connect scope probes to the physical Pmod pins below:

| Signal | Pin |
|---|---|
| SA1 | JA1 |
| SA2 | JA2 |
| SB1 | JA3 |
| SB2 | JA4 |
| SC1 | JA7 |
| SC2 | JA8 |
| SD1 | JA9 |
| SD2 | JA10 |
| EN | JB1 |
| Logic/probe ground | JA5, JA11, JB5 or JB11 |

21. Keep SW0 OFF, press and release BTN0, wait one second, then move SW0 ON.

22. Check LD3 is ON, LD1 is OFF and LD0/EN is ON, with LD2 indicating the qualified A0 voltage polarity.

23. Start the scope near 1 V/div and 2 us/div with correct probe attenuation, then use about 500 ns/div to measure the commutation actions.

24. Expect 100 kHz repetition and 500 ns action spacing, while individual gate HIGH widths include the four-step offsets.

25. Stop with SW0 OFF, confirm EN goes LOW, and turn the generator OFF before removing Arty power.

26. After any RTL edit, rerun simulation and build before programming the newly generated bitstream again.

The pre-existing PL-only ZPS7-1 warning and lack of external output-delay
constraints are documented limitations, not proof that a power stage is safe.
This firmware has no processor boot image; use temporary JTAG programming.
