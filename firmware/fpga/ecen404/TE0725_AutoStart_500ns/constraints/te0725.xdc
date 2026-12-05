# Carrier netlist checked 2026-10-22; exact module SCH-TE0725-04-72I-1-B.
# Clock and D2 use bank 14; ADC uses bank 34; eight ACTIVE gates and EN use bank 35.
# The carrier must power VCCIO34 and VCCIO35 at 3.3 V.
set_property -dict {PACKAGE_PIN P17 IOSTANDARD LVCMOS33} [get_ports clk_100mhz]
create_clock -name clk_sys -period 10.000 [get_ports clk_100mhz]
set_property -dict {PACKAGE_PIN M16 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports led]
set_property -dict {PACKAGE_PIN V9 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports adc_sclk]
set_property -dict {PACKAGE_PIN U9 IOSTANDARD LVCMOS33} [get_ports adc_sdo]
set_property -dict {PACKAGE_PIN N6 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports adc_cs_n]
set_property -dict {PACKAGE_PIN H2 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports {gates[7]}]
set_property -dict {PACKAGE_PIN G2 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports {gates[6]}]
set_property -dict {PACKAGE_PIN F4 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports {gates[5]}]
set_property -dict {PACKAGE_PIN F3 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports {gates[4]}]
set_property -dict {PACKAGE_PIN E3 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports {gates[3]}]
set_property -dict {PACKAGE_PIN D3 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports {gates[2]}]
set_property -dict {PACKAGE_PIN J2 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports {gates[1]}]
set_property -dict {PACKAGE_PIN J3 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports {gates[0]}]
set_property -dict {PACKAGE_PIN H1 IOSTANDARD LVCMOS33 DRIVE 4 SLEW SLOW} [get_ports gate_en]

# SDO is sampled through two ASYNC_REG stages at 100 MHz. Only the external
# asynchronous arrival to the first stage is excluded; stage-to-stage timing
# remains checked. The 5 MHz protocol samples 60 ns into each SCLK high phase.
set_false_path -from [get_ports adc_sdo] -to [get_cells -hier -filter {NAME =~ *sdo_meta_reg}]
# Limit FPGA register-to-pad delay for the generated serial controls.
set_max_delay -datapath_only 10.000 -to [get_ports {adc_sclk adc_cs_n}]
# Bound FPGA output-path latency, including the combinational reset mask.
set_max_delay -datapath_only 10.000 -to [get_ports {gates[*] gate_en}]
# External gate-driver propagation/mismatch and power-stage behavior are not
# modeled by this register-to-pad constraint; verify physically before use.
set_property CFGBVS VCCO [current_design]
set_property CONFIG_VOLTAGE 3.3 [current_design]
set_property BITSTREAM.GENERAL.COMPRESS TRUE [current_design]
set_property BITSTREAM.CONFIG.UNUSEDPIN PullDown [current_design]

# Conservative single-bit Master SPI boot; no quad-enable dependency.
set_property CONFIG_MODE SPIx1 [current_design]
set_property BITSTREAM.CONFIG.SPI_BUSWIDTH 1 [current_design]
set_property BITSTREAM.CONFIG.CONFIGRATE 3 [current_design]
set_property BITSTREAM.STARTUP.STARTUPCLK CCLK [current_design]
