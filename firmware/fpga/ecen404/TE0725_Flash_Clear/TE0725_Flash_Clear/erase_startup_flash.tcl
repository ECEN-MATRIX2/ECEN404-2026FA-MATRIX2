# DESTRUCTIVE WHEN SOURCED IN VIVADO: erase the entire TE0725 SPI flash.
# Exact board: TE0725-04-72I-1-B, XC7A100T, S25FL256S configuration flash.
# No replacement image is written. Does not alter local source/bit/MCS files.
# Power-cycle afterward to clear the temporary flash-programming FPGA design.

open_hw_manager
if {![llength [get_hw_servers -quiet]]} {connect_hw_server}
if {[current_hw_target -quiet] eq "" || ![get_property IS_OPENED [current_hw_target]]} {open_hw_target}
set clear_devices [get_hw_devices -quiet xc7a100t*]
if {[llength $clear_devices] != 1} {
    error "Expected exactly one XC7A100T. Check TE0725 power/XMOD and the selected Hardware Manager target. Nothing erased."
}
set clear_device [lindex $clear_devices 0]
current_hw_device $clear_device
set clear_part_name s25fl256sxxxxxx0-spi-x1_x2_x4
set clear_parts [get_cfgmem_parts -quiet -of_objects $clear_device $clear_part_name]
if {![llength $clear_parts]} {error "Expected S25FL256S flash definition not found. Nothing erased."}
set clear_cfg [get_property PROGRAM.HW_CFGMEM $clear_device]
if {$clear_cfg eq ""} {
    create_hw_cfgmem -hw_device $clear_device [lindex $clear_parts 0]
    set clear_cfg [get_property PROGRAM.HW_CFGMEM $clear_device]
}
set clear_actual_part [get_property CFGMEM_PART $clear_cfg]
if {![string equal -nocase $clear_actual_part $clear_part_name]} {
    error "Configured flash is '$clear_actual_part', not '$clear_part_name'. Correct the Hardware Manager configuration-memory entry first. Nothing erased."
}

# Erase + blank check, with programming/verification of an image disabled.
set_property PROGRAM.ADDRESS_RANGE {entire_device} $clear_cfg
set_property PROGRAM.FILES {} $clear_cfg
set_property PROGRAM.PRM_FILE {} $clear_cfg
set_property PROGRAM.UNUSED_PIN_TERMINATION {pull-none} $clear_cfg
set_property PROGRAM.ERASE 1 $clear_cfg
set_property PROGRAM.BLANK_CHECK 1 $clear_cfg
set_property PROGRAM.CFG_PROGRAM 0 $clear_cfg
set_property PROGRAM.VERIFY 0 $clear_cfg
if {[lsearch -exact [list_property $clear_cfg] PROGRAM.CHECKSUM] >= 0} {
    set_property PROGRAM.CHECKSUM 0 $clear_cfg
}

# Load Vivado's indirect SPI-access helper into FPGA RAM, not flash.
set_property PROBES.FILE {} $clear_device
set_property FULL_PROBES.FILE {} $clear_device
set clear_helper [get_property PROGRAM.HW_CFGMEM_BITFILE $clear_device]
if {$clear_helper eq "" || ![file exists $clear_helper]} {
    error "Vivado flash-access helper bitstream is missing. Nothing erased."
}
puts "Loading flash-access helper for $clear_device."
create_hw_bitstream -hw_device $clear_device $clear_helper
program_hw_devices $clear_device
puts "Erasing and blank-checking the ENTIRE $clear_part_name flash; keep carrier power and XMOD connected."
program_hw_cfgmem $clear_cfg

# Failures above stop the script; the success marker is printed only afterward.
puts "TE0725_FLASH_ERASE_AND_BLANK_CHECK_COMPLETE"
puts "SPI startup flash is blank. No replacement image was written."
puts "The temporary SPI helper is still in FPGA RAM; turn off the generator, remove carrier power and XMOD USB, then restore power to leave the FPGA unconfigured."
puts "Power LEDs may light, but the previous ADC/blinking design should not run after the power cycle."
