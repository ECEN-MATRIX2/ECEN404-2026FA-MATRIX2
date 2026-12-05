# Capstone TE0725 — 100 kHz / 500 ns / 2–3 V / FastEN

Port of `Capstone_ArtyZ7_20_500ns_2V3V_FastEN` to the TE0725-04-72I-1-B (`xc7a100tcsg324-2`) on your Capstone carrier, using its ADS7042 external ADC and its existing 12-pin matrix-board output header.

**Source package; no newly verified bitstream is included.** HDL analysis and integration-test static elaboration passed, but functional simulation and synthesis/implementation could not complete in the agent's local Vivado environment; see `VALIDATION.md` and run the supplied tests before programming.

Open `START_HERE.md` for numbered Vivado/Tcl instructions and `PINOUT.md` for every output pin.

| Item | This package |
|---|---|
| Synthesis top | `te0725_top` in `rtl/te0725_top.v` |
| Default simulation top | `te0725_tb` in `sim/te0725_tb.sv` |
| Full 60 Hz simulation top | `te0725_60hz_tb` in `sim/te0725_60hz_tb.sv` |
| Project | `build/capstone_te0725_500ns_2v3v_fasten.xpr` |
| Clock | Module's 100 MHz oscillator, package pin P17 |
| PWM requests | 100 kHz; 10 µs period; 2.5 µs HIGH per request |
| A/B request separation | 5 µs between rising edges |
| Four-step interval | 500 ns = 50 fabric clocks |
| Sequence length | Four actions at 0, 0.5, 1.0, 1.5 µs, then final hold until 2 µs |
| External analog signal | 60 Hz sine, **2–3 V at carrier `J2_MATRIX_PCB1` pin 1**, GND pin 2 |
| Outputs | Eight independent gate commands plus EN on `J1_MATRIX_PCB1` |
| RUN and RESET | Vivado VIO through XMOD/JTAG; no Arty switch/button |
| Configuration default | RUN=0, EN=0, all eight external gate commands=0 |

## What changed from Arty

The commutation cell is copied unchanged, and the controller retains the existing balanced fixed pattern and its **25% internal request duty**; individual gate-command widths differ because of four-step sequencing.

The external ADC reader is copied unchanged from your `TE0725_ADC_Test`, whose DC readings you checked after resoldering; it uses 5 MHz SCLK, a 32-clock initialization frame, and 16-clock conversion frames at 20 kSPS.

Your carrier divides the connector voltage by 10/11 before the unity-gain buffer and ADC, so nominal 3.3 V AVDD gives:

`ADC code ≈ connector voltage × 4096 / 3.63`

| Connector voltage | Nominal ADC code |
|---|---:|
| 0.5 V | 564 |
| 1.0 V | 1128 |
| 1.65 V | 1862 |
| 2.0 V | 2257 |
| 2.5 V | 2821 |
| 3.0 V | 3385 |

The polarity midpoint is therefore **2821**, with ±8-count hysteresis and three qualifying samples; it is not the Arty XADC threshold of 3084.

The missing-sample timeout is **250 µs**, increased from the Arty's 20 µs because normal samples are 50 µs apart; a frame-format error, near-rail code, or missing-sample timeout latches a fault.

Three-sample qualification adds approximately 100–150 µs after crossing the hysteresis threshold, plus serial readout and analog-path delay; this external-ADC port does not have the original XADC's polarity-detection latency, and no delay compensation is added.

The signal must track actual AC polarity with the same sense as the Arty design: a value above the midpoint is treated as positive grid polarity; a separate unsynchronized wave generator is appropriate for a logic-only test, not proof of correct commutation with an energized AC input.

`polarity_ready` means the sample threshold was qualified; it does not verify a 60 Hz frequency, a 2–3 V amplitude range, or synchronization to the power source, and the fault checks cannot establish those conditions.

## FastEN, stopping, and reset

After configuration/reset, RUN must remain OFF for 10 ms before it can arm; the scripts leave it OFF and wait for this condition.

`start_pwm.tcl` checks ADC initialization, polarity qualification, clock lock and faults before requesting RUN; EN then goes HIGH after approximately two 100 MHz synchronization cycles, while PWM waits for the 10 ms ON qualification and a 200 ns preparation interval.

`stop_pwm.tcl` clears RUN, lets an in-progress sequence finish and both legs park, then lowers EN and all external gate commands; reset, lost clock lock, and latched faults override outputs.

**Closing Vivado or unplugging XMOD USB does not clear RUN.** Keep XMOD connected for software control and run `stop_pwm.tcl` before ending a test; these scripts do not implement a JTAG-loss watchdog or a physical emergency-stop input.

This is a fixed-pattern demonstrator, not a closed-loop charger or voltage regulator; there is no measured-current input or automatic 25–27 V RMS regulation.

The retained four-step algorithm intentionally overlaps some individual transistor commands, so 500 ns is **not** an all-off deadtime or a guarantee against shoot-through; driver polarity, device numbering, actual source-voltage polarity, propagation delay and the power circuit must agree with the intended topology.

## Debugging

`status.tcl` prints ADC code, approximate connector voltage, EN, fault, polarity, ADC initialization, OFF qualification, ON qualification, MMCM lock and frame counters.

`capture_adc.tcl` stores 4096 completed frames (~204.8 ms) so a 60 Hz input is visible; use `time_us` for elapsed time because these samples are capture-qualified.

`capture_spi.tcl` and `capture_pwm.tcl` store consecutive 100 MHz clocks, so one horizontal sample is 10 ns; 500 ns is 50 samples and one PWM period is 1000 samples.

Captures are saved as `.ila` and `.csv` under `captures/` before displaying, and no script calls `display_hw_ila_data -reset`.

The single module LED is commanded steadily ON on a latched fault, blinks at 5 Hz with EN active, and is ON for 1 s/OFF for 1 s while disabled; use the status fields rather than the LED alone to judge ADC operation.

## References

- User carrier netlist: `Capstone PCB 404 Revised.kicad_sch`, exported 2026-10-22; pin assignment details in `PINOUT.md`.
- Original source: `C:/FPGA/Capstone_ArtyZ7_20_500ns_2V3V_FastEN` and `C:/FPGA/TE0725_ADC_Test`.
- [TI ADS7042 datasheet](https://www.ti.com/lit/ds/symlink/ads7042.pdf).
- [Trenz TE0725 technical reference](https://wiki.trenz-electronic.de/display/PD/TE0725+TRM).
