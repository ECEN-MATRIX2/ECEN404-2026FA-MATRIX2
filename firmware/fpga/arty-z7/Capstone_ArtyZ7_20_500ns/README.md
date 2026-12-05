# Arty Z7-20: 100 kHz PWM with 500 ns commutation

Release: 2026-10-21. Separate source package; no prebuilt bitstream included.
Extract into C:\FPGA and follow START_HERE.md.

| Timing | Setting |
|---|---|
| Internal clock | 100 MHz (10 ns) |
| PWM period | 1000 clocks = 10 us = 100 kHz |
| Internal A/B request HIGH time | 250 clocks = 2.5 us |
| A-to-B request phase shift | 500 clocks = 5 us |
| Delay between commutation actions | 50 clocks = 500 ns |
| Actions relative to sequence start | 0, 500, 1000, 1500 ns |
| Busy time including final hold | 2000 ns = 2 us |

Both 2.5 us request intervals exceed the 2.02 us parameter guard. The physical
eight gate outputs include the sequencing delays; their HIGH times are not all
2.5 us. The 500 ns step interval is not an all-gates-OFF dead time.

Functional changes from the original 100 ns release: STEP_DELAY_CYCLES changes
from 10 to 50 in dab_mc_controller.v and commutation_cell.v. No other functional
RTL changes. Clock, XADC, 1.65 V A0 threshold, pin constraints, EN, arming and
fault logic are unchanged. Startup PREPARE remains 200 ns, separate from the
500 ns commutation timing. Older releases remain separate.

Tests now check 500 ns steps, both legs against literal four-step truth-table
vectors, 100 kHz periods, 2.5 us request widths and 5 us request phase offsets.
The controlled-stop test allows 6 us for an in-flight sequence and return to LS.

Local XSim and Vivado errors blocked full verification; see VALIDATION.md and
the actual attempt logs. Build a NEW bitstream locally after tests pass; the
old 100 ns or 5 us bitstream does not implement this release.

Use for logic/driver waveform checks with the main AC source disconnected.
This timing does not establish safe powered converter operation. The driver
part and physical switching times still need confirmation. Eight independent
gate inputs are required; the older shared-gate wiring cannot reproduce this
four-step sequence. A0 from an unrelated waveform generator is a bench input,
not an actual AC polarity sensor for powered commutation.
