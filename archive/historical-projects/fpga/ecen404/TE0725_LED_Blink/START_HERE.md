# TE0725 green LED blink: 2 seconds ON / 2 seconds OFF

For TE0725-04-72I-1-B, XC7A100T-2CSG324I, Vivado part xc7a100tcsg324-2.
This is a separate project, not an Arty project and not the capstone PWM program.
The first interval after configuration is OFF for approximately 2 seconds,
then ON for 2 seconds, repeating (4-second period, 0.25 Hz).

## What is included

- rtl/te0725_led_blink.v: 100 MHz clock divider, 200,000,000 cycles per toggle.
- constraints/te0725_led_blink.xdc: clock P17, green D2/SYSLED M16, bank 14 at 3.3 V.
- scripts/create_project.tcl: create or reopen the dedicated Vivado project.
- scripts/build_bitstream.tcl: synthesis, implementation, reports, .bit and .mcs generation.
- scripts/program_ram.tcl: manually invoked temporary FPGA programming through JTAG.
- scripts/simulate.tcl and sim/: optional accelerated behavioral check.
- VALIDATION.md and validation/: actual local verification status and logs.

This release contains source, not a prebuilt .bit or .mcs; build both with step 6.
No gate-enable, PWM, ADC, wave-generator or matrix-converter interface is used.
Unused FPGA I/O pins have weak pull-downs after configuration, not driven logic-low
outputs or a hardware safety interlock; disconnect gate-driver control wiring for this test.

## Power and XMOD connections

YES: the daughter card needs power throughout JTAG programming and flash programming.
Use a regulated 3.3 V module supply through your verified carrier or suitable external
supply with at least 1 A capability; never apply 12 V directly to the module.
With the TE0790 settings below, USB supplies the data connection and does not supply
the TE0725; the adapter also receives its 3.3 V and I/O reference from the target.

1. Disconnect USB and module power before fitting or removing the programmer.
2. Verify that the programmer is a TE0790 XMOD, and match J2 pin 1 to TE0725 JB1 pin 1 with all 12 contacts aligned.
3. If the white dot is your only orientation clue, confirm it against the connector markings/drawing before applying power.
4. Set TE0790 switches S2-1 ON, S2-2 OFF, S2-3 OFF and S2-4 OFF for an externally powered TE0725.
5. Connect the computer to the XMOD's Mini-B USB socket using a data-capable cable.
6. Apply the verified external 3.3 V module supply and leave it on during programming.
7. Keep the matrix converter's high-voltage supply off and its gate-driver control wiring disconnected throughout this LED test.

The carrier must handle the module's bank supplies correctly; this LED test uses
only bank 14, whose supply is on the module, and does not validate VCCIO34/VCCIO35.
Do not add a second external supply in parallel with an already-powered carrier rail.

## Open and build (no FPGA connection is needed for building)

1. Extract the ZIP into C:\FPGA so the file C:\FPGA\TE0725_LED_Blink\rtl\te0725_led_blink.v exists.
2. Start Vivado 2025.2 and select File > Close Project if another project is open.
3. Open the Tcl Console at the bottom of the main Vivado window, not PowerShell or the standalone xsim prompt.
4. Run the command below to create or reopen the LED project.

```tcl
source {C:/FPGA/TE0725_LED_Blink/scripts/create_project.tcl}
```

5. Confirm Project Summary shows xc7a100tcsg324-2 and top module te0725_led_blink.
6. Run the build command below and wait until TE0725_LED_BUILD_PASS appears.

```tcl
source {C:/FPGA/TE0725_LED_Blink/scripts/build_bitstream.tcl}
```

7. If any error appears, stop and read that error instead of selecting an older programming file.
8. After success, locate the two generated files in C:\FPGA\TE0725_LED_Blink\images.

```text
te0725_led_blink.bit   Temporary FPGA programming
te0725_led_blink.mcs   Persistent SPI-flash programming
```

The build also writes timing_summary.txt, drc.txt and io_report.txt under build;
it checks register timing and DRC errors before exporting the programming files.
The LED output has no external synchronous receiving device and therefore no output-delay constraint.

To reopen the project on a later day, use File > Close Project and then:

```tcl
open_project {C:/FPGA/TE0725_LED_Blink/build/te0725_led_blink.xpr}
```

## Optional simulation (fast test, not a 4-second wait)

1. With the LED project open, run the simulation command below.

```tcl
source {C:/FPGA/TE0725_LED_Blink/scripts/simulate.tcl}
```

2. Look for PASS: LED initialization, half-period, repeated toggles and hardware divider checked.
3. Observe led_fast changing every 80 ns in the accelerated testbench while led_hardware remains OFF during this short run.
4. Run close_sim in Vivado before building or programming if the simulator is still open.

```tcl
close_sim
```

Only the testbench instances use smaller counter values; the FPGA default remains
200,000,000 cycles, which is exactly 2 seconds at the nominal 100 MHz clock.
The test finishes at 796 ns; $finish is a normal completion message.

## Temporary JTAG test (recommended before writing flash)

1. Connect the XMOD and external module power using the power instructions above.
2. In Vivado select Open Hardware Manager > Open Target > Auto Connect.
3. Confirm that xc7a100t is detected instead of the Arty's xc7z020.
4. Right-click xc7a100t and choose Program Device.
5. Select C:\FPGA\TE0725_LED_Blink\images\te0725_led_blink.bit and click Program.
6. Watch the module's green D2 LED for at least 8 seconds to see the repeated 2-second OFF/ON intervals.

After the hardware connection is confirmed, this supplied Tcl script can replace
the manual file-selection/programming steps and will refuse to select zero or
multiple XC7A100T devices:

```tcl
source {C:/FPGA/TE0725_LED_Blink/scripts/program_ram.tcl}
```

Programming SRAM does not change flash; the previous flash design can return after
a power cycle, so temporary success does not establish that flashing is complete.
Red D3 normally goes OFF when DONE goes high after configuration; this test blinks
green D2 on the TE0725, not an LED on the XMOD or carrier.

## Persistent SPI flash (start only after the temporary test works)

1. Leave both external module power and the XMOD USB connection in place throughout flashing.
2. In Hardware Manager right-click xc7a100t and select Add Configuration Memory Device.
3. Search for s25fl256s and select s25fl256sxxxxxx0-spi-x1_x2_x4.
4. Accept the prompt to program the configuration memory device.
5. Select C:\FPGA\TE0725_LED_Blink\images\te0725_led_blink.mcs as the configuration file.
6. Select Configuration File Only as the address range and Pull-down for unused I/O pins.
7. Enable Erase, Program and Verify, leave Create SVF Only unchecked, and click OK to begin.
8. Wait for successful programming and verification before disconnecting anything.
9. With power removed, make sure the module's optional J3 jumper is open for normal SPI-flash boot.
10. Disconnect the XMOD USB, then restore only the external module supply and watch D2 for at least 8 seconds.
11. Confirm the 2-second OFF/ON pattern starts automatically without a Vivado programming command.

Writing this image replaces the existing boot image in the affected flash sectors.
The onboard flash is S25FL256SAGBHI20, 256 Mbit = 32 MB; the supplied build script
creates the x4 MCS at address 0 and uses matching x4 bitstream configuration.
There is no Zynq processor, FSBL or BOOT.BIN required for this Artix-7 blink test.

J3 normally has no header fitted; do not bridge unidentified pads.
If flash programming fails because of boot-mode issues, the documented J3 option
selects JTAG-only mode when closed and SPI boot when open; identify the actual
hardware before using it and reopen it for the final power-cycle test.

## If the module is not detected or the LED does not blink

- Check external power first; USB alone is not enough with S2-4 OFF.
- Measure TP9 relative to TP10 for approximately 3.3 V on the TE0725 itself.
- Check TP6 = 1.0 V, TP7 = 1.8 V and TP8 = 2.5 V relative to TP10.
- Check all 12 XMOD contacts, orientation, the four DIP settings and the USB data cable with power disconnected before reseating anything.
- Install Vivado cable drivers if the compatible XMOD does not appear in Hardware Manager.
- Select the .bit generated by this project, not any Arty or older capstone image.
- A blinking D2 proves this small design is running, not that the ADC, carrier I/O banks, PWM mapping or converter is validated.

## Sources

- Exact module schematic, pages 5, 7, 8 and 13: https://www.trenz-electronic.de/trenzdownloads/Trenz_Electronic/Modules_and_Module_Carriers/3.5x7.3/TE0725/REV04/Documents/SCH-TE0725-04-72I-1-B.PDF
- Module power and XMOD settings: https://wiki.trenz-electronic.de/display/PD/TE0725%2BTRM
- XMOD: https://wiki.trenz-electronic.de/display/PD/TE0790%2BTRM
- J3 revision note: https://wiki.trenz-electronic.de/display/PD/PCN-20240302%2BTE0725-03%2Bto%2BTE0725-04%2BHardware%2BRevision%2BChange
- Vivado flash instructions: https://docs.amd.com/r/2025.2-English/ug908-vivado-programming-debugging/Programming-a-Configuration-Memory-Device
- Flash part entry confirmed in this installation's Vivado/data/xicom/xicom_cfgmem_part_table.csv.
