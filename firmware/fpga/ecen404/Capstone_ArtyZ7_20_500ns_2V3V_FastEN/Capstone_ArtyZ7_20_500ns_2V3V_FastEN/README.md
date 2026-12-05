# Arty Z7-20: 2-3 V sensing and immediate SW0 enable

Prepared 2026-10-27 as a separate update of Capstone_ArtyZ7_20_500ns.
Target: xc7z020clg400-1; Vivado 2025.2.

This is a source package; it contains no generated bitstream. Read START_HERE.md for simulation, build and RAM programming commands, and VALIDATION.md for the tests that could and could not be completed.

## Behavior changed

- The polarity midpoint is now nominally 2.5 V at J1 A0, ADC code 3084 with the existing 3.32:1 input scaling; use a 60 Hz input ranging from 2 V to 3 V.
- Polarity still uses an 8-count hysteresis band (about 6.5 mV each side of the midpoint) and three qualifying samples.
- After SW0 has been OFF for at least 10 ms following configuration/reset, EN goes HIGH when the synchronized SW0 input turns ON, nominally within two 100 MHz clock edges; it no longer waits for the ON debounce, ADC qualification, or PREPARE state.
- All eight gate commands remain LOW while the controller is OFF, even when early EN is HIGH.
- PWM still waits for the existing 10 ms ON debounce, ADC initialization, qualified polarity, and 200 ns PREPARE state.
- Reset, clock loss and a latched ADC fault override EN and gate commands.
- Switching SW0 OFF during operation retains EN through the existing controlled PARK sequence; allow approximately 6 us for the gate commands and EN to return LOW.
- Starting with SW0 already ON does not arm the board; observe a stable OFF first.

The original project in C:/FPGA/Capstone_ArtyZ7_20_500ns is unchanged.

## Timing retained

| Item | Value |
| --- | --- |
| Controller clock | 100 MHz, generated from the board's 125 MHz clock |
| PWM request repetition | 100 kHz / 10 us period |
| Request A to request B rising edge separation | 5 us |
| Request HIGH duration | 2.5 us |
| Delay between commutation steps | 500 ns |

The 500 ns interval is between four-step commutation actions; it is not an all-gates-OFF dead time. Final gate pulse widths differ from the internal PWM requests. This remains a fixed-pattern bench controller with no measured current feedback; the update does not establish safe operation of an energized converter.

## Connections retained

| Signal | Physical connector pin |
| --- | --- |
| SA1, SA2, SB1, SB2 | JA1, JA2, JA3, JA4 respectively |
| SC1, SC2, SD1, SD2 | JA7, JA8, JA9, JA10 respectively |
| Active-HIGH EN | JB1 |
| Analog input | J1 A0, 2-3 V relative to board GND |
| Common logic/signal ground | JA5/JA11, JB5/JB11, or J7 GND |

JA6/JA12 and JB6/JB12 are 3.3 V power pins, not signal pins.

| LED | Meaning |
| --- | --- |
| LD0 | Actual EN output; may light before PWM starts |
| LD1 | Latched ADC fault |
| LD2 | Qualified input polarity relative to 2.5 V |
| LD3 | Clock locked |

A correct 2-3 V, 60 Hz input should make LD2 change each half-cycle; visual persistence may make it look continuously lit. LD1 must be OFF to enable outputs. Changing the midpoint does not identify or remove the earlier fault: the existing code still latches a fault for ADC codes outside 16..4079 or for missing ADC updates for about 20 us after initialization. Once the input is valid, BTN0 clears the latch; leave SW0 OFF long enough to rearm before turning it ON.

## Programming

Use scripts/program_ram.tcl only after this package's build script reports ARTY_2V3V_FASTEN_BUILD_PASS. It programs the newly generated prebuilt/arty_z7_2v3v_fasten.bit into FPGA RAM; it does not modify flash. Keep USB power connected. No ILA is included in this design.
