# ECEN404 2026FA MATRIX2

Start with the subsystem guides below. Each project keeps its own source, libraries, build scripts and validation notes.

| Area | Start here |
| --- | --- |
| Hardware and PCB projects | [Hardware guide](hardware/README.md) |
| Physical design and 3D-printed enclosure | [Enclosure CAD, print files and empty rear-housing render](hardware/physical-design/3d-print-design/) |
| Firmware, including STM32 v4.15 and v4.3 | [Firmware guide](firmware/README.md) |
| FPGA projects: Arty Z7 and TE0725 | [FPGA variant index](firmware/fpga/README.md) |
| Mobile app | [App source](software/mobile-app/scooter-app/) — app updates belong under `software/` |
| Combined BOM and budgets | [Purchasing files](hardware/bom/) |
| Reports, presentations and validation | [Document guide](docs/README.md) |
| Photos, videos and showcase | [Media guide](media/README.md) |
| Original FPGA imports and earlier records | [Archive guide](archive/README.md) |

```text
hardware/     PCB designs, physical enclosure design, integration boards and purchasing
firmware/     fpga/, stm32/, esp32/ and offline checks
software/     mobile app (unchanged by the reorganization)
docs/         reports/, presentations/, validation/, references/, imports/
media/        photos/, videos/, showcase/
archive/      complete historical projects and older import records
```

## Choosing a baseline

The STM32 [v4.15 bench revision](firmware/stm32/NIU_Throttle_Comms_v4_15/) and [v4.3 paired baseline](firmware/stm32/NIU_Throttle_Comms_v4_3/) are both retained. Read the selected version's contract and validation notes. The team communications ESP32 and motor-integration ESP32 are distinct projects; do not substitute one solely because its name looks similar.

The FPGA guide lists every source variant and links its supplied validation. No FPGA variant is designated hardware-qualified by this folder change. Imported programming files remain tied to their original project and evidence.

## Working in this repository

Create a branch for functional changes, review the diff and merge after relevant checks pass. Run app commands from `software/mobile-app/scooter-app/`. Use the firmware and hardware guides for project-specific commands. Do not commit fresh caches or local environment files. Videos and large binary files use Git LFS.

Original import manifests retain historical paths. [The relocation map](docs/imports/reorganization-2026-12-05.json) resolves those paths and records the preserved original Git blobs. The six restricted videos previously excluded by request remain excluded.
