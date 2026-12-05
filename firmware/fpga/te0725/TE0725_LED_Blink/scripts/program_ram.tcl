# Run manually in Vivado after the successful LED build and power checks.
# This programs FPGA SRAM only; it does not erase or modify the flash.
set te_root [file normalize [file join [file dirname [info script]] ..]]
set te_bit [file join $te_root images te0725_led_blink.bit]
if {![file exists $te_bit]} {error "Build first: images/te0725_led_blink.bit is missing."}
open_hw_manager
if {![llength [get_hw_servers -quiet]]} {connect_hw_server}
if {[current_hw_target -quiet] eq "" || ![get_property IS_OPENED [current_hw_target]]} {
    open_hw_target
}
set te_devices [get_hw_devices -quiet xc7a100t*]
if {[llength $te_devices] != 1} {
    error "Expected exactly one XC7A100T; check TE0725 power, cable and selected target."
}
set te_device [lindex $te_devices 0]
current_hw_device $te_device
set_property PROGRAM.FILE $te_bit $te_device
program_hw_devices $te_device
refresh_hw_device $te_device
puts "FPGA programmed: green D2 should alternate OFF/ON every 2 seconds."
