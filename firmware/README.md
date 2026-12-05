# Firmware

| Platform | Source |
| --- | --- |
| FPGA | [All fourteen ECEN 404 variants](fpga/README.md), grouped by board |
| STM32 motor, v4.15 | [Current supplied bench revision](stm32/NIU_Throttle_Comms_v4_15/README.md) |
| STM32 motor, v4.3 | [Earlier paired baseline](stm32/NIU_Throttle_Comms_v4_3/) |
| ESP32 motor integration, v4.3 | [Paired UART/BLE source](esp32/motor-integration/NIU_ESP_Comms_v4_3/) |
| ESP32 team communications | [Separate team project](esp32/team-comms/) |

## Offline checks

From the repository root, run `python firmware/run_checks.py` for the v4.3 paired firmware checks. This requires a C++17 compiler and Python with Tkinter. It performs offline tests and does not connect to boards.

The v4.15 project's README documents its own offline launch and GUI tests. Its protocol contract refers to the v4.4 ESP protocol; the imported motor-integration ESP package is v4.3. Confirm the required matching ESP revision before pairing versions.

Build a selected STM32 or motor-integration ESP32 project with its `platformio.ini`. No firmware runtime, pin assignments, control thresholds or PCB design was changed during reorganization.
