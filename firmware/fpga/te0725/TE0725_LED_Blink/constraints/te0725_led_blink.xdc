# Trenz SCH-TE0725-04-72I-1-B, page 8 (bank 14).
set_property PACKAGE_PIN P17 [get_ports clk_100mhz]
set_property IOSTANDARD LVCMOS33 [get_ports clk_100mhz]
create_clock -name clk_sys -period 10.000 [get_ports clk_100mhz]

set_property PACKAGE_PIN M16 [get_ports led]
set_property IOSTANDARD LVCMOS33 [get_ports led]
set_property DRIVE 4 [get_ports led]
set_property SLEW SLOW [get_ports led]

# Bank 0 and bank 14 are powered from the module's 3.3 V rail.
set_property CFGBVS VCCO [current_design]
set_property CONFIG_VOLTAGE 3.3 [current_design]
set_property CONFIG_MODE SPIx4 [current_design]
set_property BITSTREAM.CONFIG.SPI_BUSWIDTH 4 [current_design]
set_property BITSTREAM.GENERAL.COMPRESS TRUE [current_design]
set_property BITSTREAM.CONFIG.UNUSEDPIN PullDown [current_design]
# Unused pin pull-downs are weak; they are not a gate-driver interlock.
