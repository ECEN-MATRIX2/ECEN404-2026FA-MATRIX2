# Carrier connections

These are schematic pin numbers, not a guess about left/right orientation when looking at the assembled board; use the connector's pin-1 mark and numbered pads.

## `J1_MATRIX_PCB1` — 12-pin output connector

| Header pin | Carrier net / function | RTL output | TE0725 package pin | Carrier FPGA header |
|---:|---|---|---|---|
| 1 | SA2 | gates[6] | G2 | J1_FPGA1 pin 7 |
| 2 | SA1 | gates[7] | H2 | J1_FPGA1 pin 8 |
| 3 | SB2 | gates[4] | F3 | J1_FPGA1 pin 9 |
| 4 | SB1 | gates[5] | F4 | J1_FPGA1 pin 10 |
| 5 | SC2 | gates[2] | D3 | J1_FPGA1 pin 11 |
| 6 | SC1 | gates[3] | E3 | J1_FPGA1 pin 12 |
| 7 | SD2 | gates[0] | J3 | J1_FPGA1 pin 13 |
| 8 | SD1 | gates[1] | J2 | J1_FPGA1 pin 14 |
| 9 | 3.3 V power net | Not an FPGA output | — | — |
| 10 | Enable | gate_en | H1 | J1_FPGA1 pin 16 |
| 11 | 12V_SAFE power net | Not an FPGA output | — | — |
| 12 | GND | Signal reference | — | — |

The eight gate signals pass through the carrier's series resistors R18–R25; EN and the gate outputs use 3.3 V logic, active HIGH.

Pins 9 and 11 are board power nets, not additional PWM pins, and this firmware does not control their voltage or authorize connecting two supplies together.

## `J2_MATRIX_PCB1` — analog input connector

| Pin | Function |
|---:|---|
| 1 | VAC_IN: 2–3 V, 60 Hz, centered at 2.5 V |
| 2 | GND |

This connects through R15=1 kΩ and R16=10 kΩ, the U3 buffer, and R17 to U4; do not apply the analog input to a TE0725 digital header pin.

## ADC and module signals

| Signal | TE0725 package pin | Carrier FPGA header | ADS7042 pin |
|---|---|---|---|
| ADC SCLK | V9 | J2_FPGA1 pin 7 | U4 pin 2 |
| ADC SDO input | U9 | J2_FPGA1 pin 8 | U4 pin 3 |
| ADC CS_N | N6 | J2_FPGA1 pin 9 | U4 pin 4 |
| 100 MHz oscillator | P17 | On-module | — |
| D2 LED control | M16 | On-module | — |

The carrier supplies VCCIO34 and VCCIO35 at 3.3 V; the constraints use LVCMOS33 for these ADC and gate-control pins.

RUN and RESET come from the VIO debug core over XMOD/JTAG, so no additional carrier header pin is consumed for those controls.
