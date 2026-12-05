# TE0725 external ADC test — start here

Dedicated test for the **TE0725-04-72I-1-B** on your **Capstone PCB 404 Revised** carrier, with **ADS7042IDCUR**, R15 = 1 kΩ, R16 = 10 kΩ, and OPA314.

This program measures the external ADC through the existing carrier traces and displays the results in Vivado's Integrated Logic Analyzer (ILA) through your XMOD/JTAG connection; no UART terminal or extra SPI jumpers are needed.

The FPGA samples at **20,000 samples/second**, using a **5 MHz SPI clock** and the module's **100 MHz oscillator**. All eight PWM outputs and GATE_EN are held LOW after this design is configured. D2 blinks **2 seconds OFF / 2 seconds ON** as a heartbeat; blinking does not prove that the ADC works.

**Validation status:** Vivado 2025.2 accepted the RTL/testbench syntax and completed static elaboration of the testbench, but its local simulation executable failed to compile; full Vivado synthesis/implementation could not be launched from this session. No bitstream, completed simulation PASS, or hardware measurement is claimed. See `VALIDATION.md` for the exact limits. The scripts below build the actual `.bit` and matching `.ltx` on your computer, and programming requires the build-success marker.

## 1. Extract and open the project

1. Extract the ZIP into `C:\FPGA` so that the file `C:\FPGA\TE0725_ADC_Test\scripts\create_project.tcl` exists, with only one `TE0725_ADC_Test` folder in the path.
2. Open **Vivado 2025.2**, save any existing work, and use **File → Close Project** if another project is open.
3. Open the **Tcl Console** at the bottom of the main Vivado window and run:

   ```tcl
   source {C:/FPGA/TE0725_ADC_Test/scripts/create_project.tcl}
   ```

4. Confirm the FPGA part with:

   ```tcl
   get_property PART [current_project]
   ```

   The result must be `xc7a100tcsg324-2`; this project does not use the Arty or a Zynq part.

All Tcl commands in this guide run in **Vivado's Tcl Console**, not PowerShell, Command Prompt, or a standalone `xsim%` console. Do not type a PowerShell `&` before a Tcl command. Artix-7 device support must be installed; Trenz board files are not required.

## 2. Run the included simulation

5. Run the digital testbench:

   ```tcl
   source {C:/FPGA/TE0725_ADC_Test/scripts/simulate.tcl}
   ```

6. Wait for a line beginning `ADC_TEST_SIM_PASS:` in the Tcl Console and check that no assertion or fatal error appears.
7. Inspect `analog_code`, `adc_raw`, `adc_cs_n`, `adc_sclk`, `data_valid`, and `frame_error` in the waveform window, then close simulation with:

   ```tcl
   close_sim
   ```

The testbench supplies artificial digital ADC values, deliberately injects one stuck-high and one stuck-low condition, and tests an FPGA-only reset. It accelerates startup/LED timing to shorten simulation. It does **not** measure your physical ADC or reproduce analog component tolerances. A stuck-high test is expected to raise a frame error; a stuck-low input resembles a valid zero and is intentionally shown as undetectable by framing alone.

The test checks bit order, extreme and walking-bit values, 32-clock startup calibration, 16-clock normal frames, 5 MHz SPI, a 50 µs sampling interval, disabled PWM/EN outputs, and error-counter/reset behavior. A normal SPI transaction lasts 3.3 µs with CS low, followed by 46.7 µs with CS high.

## 3. Build the FPGA image

8. Run:

   ```tcl
   source {C:/FPGA/TE0725_ADC_Test/scripts/build_bitstream.tcl}
   ```

9. Wait for **`TE0725_ADC_BUILD_PASS`** before programming anything, and stop to inspect any red error instead of using an older bitstream.

The build creates the ILA IP, runs synthesis/implementation, checks setup/hold timing and DRC errors, and writes:

```text
C:\FPGA\TE0725_ADC_Test\images\te0725_adc_test.bit
C:\FPGA\TE0725_ADC_Test\images\te0725_adc_test.ltx
C:\FPGA\TE0725_ADC_Test\images\BUILD_OK.txt
```

The `.bit` programs the FPGA; the matching `.ltx` identifies its ILA probes. Timing, I/O, utilization and DRC reports are saved under `build`. The ILA and its debug hub use the module's running 100 MHz clock.

## 4. Connect and power the carrier

10. Turn off the carrier supply and the waveform-generator output, and keep the carrier disconnected from the matrix converter/power stage for this ADC-only test.
11. Seat the TE0725 correctly on its carrier and attach the XMOD with pin 1 aligned to pin 1 and all 12 JTAG contacts correctly engaged.
12. If your adapter is the **TE0790 XMOD**, use the TE0725-recommended switches **S2-1 ON; S2-2, S2-3, S2-4 OFF**, and make switch/orientation changes only while unpowered.
13. Connect the XMOD's USB port to your computer and connect the carrier's normal **12 VDC input supply**, which the carrier regulates to 3.3 V for the daughter card.
14. Turn on the carrier supply and verify approximately **3.3 V from TP3 to carrier GND**, then approximately **3.3 V from C16 pad 2 to carrier GND** for the filtered ADC analog supply.

Keep **both carrier power and XMOD USB connected** during programming and captures. USB provides the JTAG connection; the carrier supplies the ADC/module in this setup. Do not connect 12 V directly to the TE0725 or to an ADC signal pin. If probing a capacitor pad is impractical, use an accessible point on the same net; avoid bridging adjacent pads.

## 5. Program the TE0725 temporarily

15. Run:

   ```tcl
   source {C:/FPGA/TE0725_ADC_Test/scripts/program_ram.tcl}
   ```

16. Confirm `TE0725_ADC_PROGRAMMED` appears and that Hardware Manager shows an **xc7a100t** with one ILA.
17. Check D2 for the 2-second blink, while remembering that the ADC still needs the measurement tests below.

This programs **FPGA SRAM only**; it does not overwrite the existing flash/LED-blink image. After power cycling, run `program_ram.tcl` again before taking ADC readings. You do not need to rebuild unless you change the source. Leave the XMOD attached to see readings in Vivado.

## 6. Connect the test input

18. With the generator output OFF, connect its signal lead to **J2_MATRIX_PCB1 pin 1** and its return/shield to **J2_MATRIX_PCB1 pin 2 (GND)**.
19. Set the generator's load setting to **High-Z** and verify the actual connector voltage with a meter/scope before enabling the output.

These are the small two-pin **matrix interface input** contacts on your carrier, **not** the 50-pin `J2_FPGA1` socket. Pin 1 feeds R15 and the analog front end; the schematic uses the names `VAC_IN` / `ADC_OUT` on this path. Despite those names, this is a **0–3.3 V test input**, never a direct 120 VAC connection.

The ADC's SPI connections already run through the carrier; no Arty XGND/XVREF connections apply here. Keep the generator between 0 and 3.3 V and power the carrier before enabling its input signal. Disable the generator output before turning the carrier off.

## 7. Read three DC levels in Vivado

20. Start with a measured **0.50 V DC** generator output, enable it, and run:

   ```tcl
   source {C:/FPGA/TE0725_ADC_Test/scripts/capture_samples.tcl}
   ```

21. In the ILA waveform window, right-click `adc_raw[11:0]` (it may have a hierarchy prefix), select **Radix → Unsigned Decimal**, and place the cursor on a sample to read its value.
22. Check `initialized = 1`, `data_valid = 1`, `frame_error = 0`, and a `frame_errors` counter that remains unchanged, ideally zero since programming.
23. Repeat the same capture command at **1.65 V DC** and **3.00 V DC**, recording the measured connector voltage and ADC code at each point.

Expected approximate values for a **3.300 V ADC analog supply** and your nominal resistors:

| Input at J2_MATRIX_PCB1 pin 1 | ADC AINP after divider/buffer | Expected decimal `adc_raw` |
|---:|---:|---:|
| 0.50 V | 0.455 V | 564 |
| 1.65 V | 1.500 V | 1862 |
| 3.00 V | 2.727 V | 3385 |

Small differences/noise are expected; these are nominal predictions, not a precision pass/fail tolerance. Your divider is `10 kΩ / (1 kΩ + 10 kΩ) = 10/11`, so **1.65 V at the connector is not ADC midscale**. The ADC uses its **actual AVDD** as reference.

For a more accurate comparison, measure **C14 pad 2 to GND** (ADC AINP) and **C16 pad 2 to GND** (AVDD), and calculate:

```text
Expected ADC code ≈ floor(4096 × measured AINP / measured AVDD), limited to 0…4095
ADC input voltage ≈ adc_raw × measured AVDD / 4096
Connector voltage ≈ ADC input voltage × 11/10    (nominal divider correction)
```

Wait at least a few milliseconds after changing a DC level before capturing. These interior test levels avoid confusing buffer/ADC end-of-range behavior with a wiring fault. If all levels give exactly 0 or exactly 4095, or the reading does not change when the measured input changes, the test has not passed even if the LED blinks.

## 8. Show the 60 Hz sine wave

24. Set the generator to **sine, 60 Hz, 1.00 Vpp, +1.65 V offset**, keeping High-Z selected, and confirm the actual connector voltage spans about **1.15–2.15 V**.
25. Run another capture:

   ```tcl
   source {C:/FPGA/TE0725_ADC_Test/scripts/capture_samples.tcl}
   ```

26. Right-click `adc_raw`, choose **Radix → Unsigned Decimal**, then **Waveform Style → Analog**, enlarge that row if needed, and use **Zoom Fit**.

You should see roughly **12 sine cycles** across the 4096-point capture, with codes approximately **1298–2426**, centered near **1862**, assuming nominal divider values and AVDD = 3.300 V. The carrier's input filter adds a small phase shift and negligible amplitude loss at 60 Hz.

**Time-axis detail:** this capture stores a sample only when `sample_strobe = 1`, so adjacent displayed points represent **50 µs of real time**, not 10 ns. Vivado may display a compressed axis based on the 100 MHz ILA clock; use the `time_us` probe, whose adjacent values differ by 50, or multiply sample-index differences by 50 µs. About 333 samples between sine peaks means about 16.65 ms, or approximately 60 Hz. Do not interpret the compressed displayed axis as the analog frequency.

Captures are snapshots, not a continuously updating scope display. Rerun `capture_samples.tcl` whenever you want fresh readings. Each capture is also saved as `.ila` and `.csv` under `C:\FPGA\TE0725_ADC_Test\captures`.

## 9. Optional: inspect SPI instead of the slow analog waveform

27. Run:

   ```tcl
   source {C:/FPGA/TE0725_ADC_Test/scripts/capture_spi.tcl}
   ```

28. Zoom around `adc_cs_n` falling and inspect `adc_sclk`, `sdo_sync`, `adc_raw`, and `data_valid`.

This capture records **every 100 MHz clock**, so its points are genuinely **10 ns apart**. A normal frame should have 16 SPI clocks at 5 MHz (200 ns clock period), CS low for 3.3 µs, then a high interval before the next frame. The full 4096-point SPI capture covers 40.96 µs and usually contains one normal transaction. Startup calibration uses 32 clocks but occurs only once after configuration/reset and is normally finished before JTAG capture is armed.

`sdo_sync` is the data after the FPGA's two-register input synchronizer; it is delayed relative to the physical ADC SDO pin. The final `adc_raw` is the decoded 12-bit value. The reader checks serial padding bits, but this is not a CRC and cannot detect every disconnected or damaged ADC; the measured DC changes and sine-wave response are essential.

## 10. Reopen later and finish

29. To reopen the project later, start Vivado, close any other project, and run:

   ```tcl
   source {C:/FPGA/TE0725_ADC_Test/scripts/create_project.tcl}
   ```

30. With the carrier powered and XMOD attached, run `program_ram.tcl` after any power cycle and then `capture_samples.tcl` for another measurement.
31. When finished, turn OFF the generator output, turn OFF the carrier supply, and unplug/reposition hardware only after power is removed.

Successful DC and sine tests demonstrate the analog front end, external ADC, carrier SPI wiring, FPGA reader, and JTAG readout working together; they do not validate the complete converter or its switching algorithm.

## Troubleshooting

| Symptom | Check / action |
|---|---|
| `invalid command name "&"` | You pasted PowerShell syntax into Tcl; use the `source {...}` command shown here. |
| `invalid command name "open_file"` | Create/open the project with `source {.../create_project.tcl}`; do not use `open_file`. |
| Another project is open | Save your work, select File → Close Project, then source `create_project.tcl` again. |
| FPGA part not found | Add Artix-7 device support to Vivado; this project uses `xc7a100tcsg324-2`. |
| TclStore `appinit` failure | Start a fresh Vivado 2025.2 GUI session and source this project's script; its helper adds installed TclStore search paths for that session. If the installed package is missing, repair the installation and keep the complete error text. |
| Simulation never prints PASS | Inspect the first error in the Tcl Console and build logs; the local XSim C-compilation failure is documented in `VALIDATION.md` and must not be mistaken for a passing simulation. |
| No `TE0725_ADC_BUILD_PASS` | Stop before programming and inspect synthesis/implementation/timing messages. |
| No `xc7a100t` hardware device | Check carrier 3.3 V, XMOD alignment/settings, USB data cable, cable drivers, and Hardware Manager connection. |
| FPGA appears but ILA is missing | Run `program_ram.tcl` with this build's matching `.bit` and `.ltx`; check the 100 MHz clock and that an old flash image has not reloaded. |
| Capture waits/times out | Confirm the ADC test, not the LED-only image, is configured; check that ILA `sample_strobe`/CS/SCLK are active using the SPI capture. |
| Reading is always 0 | Verify input/AINP voltage and AVDD/DVDD; a stuck-low SDO can look like a valid zero and will not necessarily raise `frame_error`. |
| `frame_error = 1` / counter increases | Check ADC power, ground, SDO continuity, and CS/SCLK using the SPI capture; padding errors point to a communication/power issue. |
| 1.65 V gives approximately 1862 | This is expected with the 1 kΩ / 10 kΩ input divider. |
| Sine amplitude looks doubled | Set the generator load to High-Z and verify actual voltage at the input with a scope. |
| Sine appears to have the wrong frequency | Use `time_us` or 50 µs per stored point in the qualified sample capture. |
| Readings do not change immediately on screen | The display is a saved capture; run `capture_samples.tcl` again. |

## Pin mapping and source references

| Function | Carrier/module connection | FPGA package pin |
|---|---|---|
| ADC serial clock | J2_FPGA1.7 → module J2.7 → ADS7042 pin 2 | V9 |
| ADC serial data | J2_FPGA1.8 → module J2.8 ← ADS7042 pin 3 | U9 |
| ADC chip select | J2_FPGA1.9 → module J2.9 → ADS7042 pin 4 | N6 |
| 100 MHz oscillator | Internal module connection | P17 |
| Green D2 heartbeat | Internal module connection | M16 |

The carrier supplies VCCIO34/VCCIO35 at 3.3 V; see the XDC for the eight disabled PWM pins and GATE_EN. Mapping was checked against your KiCad schematic/PCB pad nets and the exact module schematic; this does not replace checking the assembled hardware.

- [TI ADS7042 datasheet, SBAS608C](https://www.ti.com/lit/ds/symlink/ads7042.pdf): ADC reference, serial framing, startup/recalibration and timing.
- [Exact TE0725-04-72I-1-B schematic](https://www.trenz-electronic.de/trenzdownloads/Trenz_Electronic/Modules_and_Module_Carriers/3.5x7.3/TE0725/REV04/Documents/SCH-TE0725-04-72I-1-B.PDF): connector/package mapping, clock and LED.
- [TE0725 technical reference](https://wiki.trenz-electronic.de/display/PD/TE0725%2BTRM): power, JTAG and TE0790 switch recommendations.
- [AMD Vivado 2025.2 run_hw_ila](https://docs.amd.com/r/2025.2-English/ug835-vivado-tcl-commands/run_hw_ila): hardware capture control.
- [AMD waveform display tutorial](https://docs.amd.com/r/2025.2-English/ug936-vivado-tutorial-programming-debugging/Displaying-the-Sine-Wave): analog waveform display; this ADC uses unsigned decimal codes.
