# FPGA project index

Vivado source variants are grouped by board. Each project retains its internal RTL, constraints, simulation, scripts and validation paths. Choose the design deliberately; diagnostic projects and four-PWM bench designs are not interchangeable with converter control.

| Project | Purpose | Validation |
| --- | --- | --- |
| [Capstone_ArtyZ7_20](arty-z7/Capstone_ArtyZ7_20/) | Eight-output commutation, 100 ns variant | [Supplied evidence](arty-z7/Capstone_ArtyZ7_20/VALIDATION.md) |
| [Capstone_ArtyZ7_20_250ns](arty-z7/Capstone_ArtyZ7_20_250ns/) | Eight-output commutation, 250 ns variant | [Supplied evidence](arty-z7/Capstone_ArtyZ7_20_250ns/VALIDATION.md) |
| [Capstone_ArtyZ7_20_4PWM_Bench_250ns](arty-z7/Capstone_ArtyZ7_20_4PWM_Bench_250ns/) | Four-PWM bench design | [Supplied evidence](arty-z7/Capstone_ArtyZ7_20_4PWM_Bench_250ns/VALIDATION.md) |
| [Capstone_ArtyZ7_20_500ns](arty-z7/Capstone_ArtyZ7_20_500ns/) | 500 ns commutation variant | [Supplied evidence](arty-z7/Capstone_ArtyZ7_20_500ns/VALIDATION.md) |
| [Capstone_ArtyZ7_20_500ns_2V3V_FastEN](arty-z7/Capstone_ArtyZ7_20_500ns_2V3V_FastEN/) | 500 ns / 2–3 V / FastEN variant | [Supplied evidence](arty-z7/Capstone_ArtyZ7_20_500ns_2V3V_FastEN/VALIDATION.md) |
| [Capstone_ArtyZ7_20_8PWM_Test_5us](arty-z7/Capstone_ArtyZ7_20_8PWM_Test_5us/) | Eight-output 5 us experiment; supplied validation records blocked build/regression | [Supplied evidence](arty-z7/Capstone_ArtyZ7_20_8PWM_Test_5us/VALIDATION.md) |
| [Capstone_TE0725_500ns_2V3V_FastEN](te0725/Capstone_TE0725_500ns_2V3V_FastEN/) | TE0725 source port; partial supplied validation | [Supplied evidence](te0725/Capstone_TE0725_500ns_2V3V_FastEN/VALIDATION.md) |
| [TE0725_ADC_Test](te0725/TE0725_ADC_Test/) | ADC bench diagnostic; partial supplied validation | [Supplied evidence](te0725/TE0725_ADC_Test/VALIDATION.md) |
| [TE0725_AutoStart_500ns](te0725/TE0725_AutoStart_500ns/) | Automatic qualification controller; supplied simulation results, no hardware qualification | [Supplied evidence](te0725/TE0725_AutoStart_500ns/VALIDATION.md) |
| [TE0725_Flash_Clear](te0725/TE0725_Flash_Clear/) | Flash clearing utility | [Supplied evidence](te0725/TE0725_Flash_Clear/START_HERE.txt) |
| [TE0725_Flash_Clear_v2](te0725/TE0725_Flash_Clear_v2/) | Flash clearing utility revision | [Supplied evidence](te0725/TE0725_Flash_Clear_v2/START_HERE.txt) |
| [TE0725_LED_Blink](te0725/TE0725_LED_Blink/) | Board/LED bring-up test | [Supplied evidence](te0725/TE0725_LED_Blink/VALIDATION.md) |
| [TE0725_SDO_Pin_Test](te0725/TE0725_SDO_Pin_Test/) | SDO input/pin diagnostic | [Supplied evidence](te0725/TE0725_SDO_Pin_Test/VALIDATION.txt) |
| [TE0725_SDO_Timing](te0725/TE0725_SDO_Timing/) | SDO sampling-timing diagnostic; candidate correction | [Supplied evidence](te0725/TE0725_SDO_Timing/README.txt) |

## Opening a source project

Read its `START_HERE`, `README` and validation record. Start Vivado 2025.2, change into the selected project folder and use its supplied project-creation script. The scripts derive the root from their own location. Fresh `build/` output is ignored; the old generated project files and build caches are preserved in [complete historical snapshots](../../archive/historical-projects/fpga/).

Generated IP source and old output are retained in those snapshots. The project-creation Tcl scripts reconstruct the configured ILA/VIO IP. Do not treat a historical success marker as certification of a later RTL revision.

[Programming-artifact catalog](releases/README.md) · [Original ECEN 403 project](../../archive/historical-projects/fpga/ecen403/) · [Relocation record](../../docs/imports/reorganization-2026-12-05.json)
