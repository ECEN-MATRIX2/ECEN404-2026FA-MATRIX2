set pin_root [file normalize [file join [file dirname [info script]] ..]]
foreach pin_file {te0725_sdo_pin_test.bit te0725_sdo_pin_test.ltx BUILD_OK.txt} {
    if {![file exists [file join $pin_root images $pin_file]]} {error "Missing $pin_file; run build_bitstream.tcl first."}
}
open_hw_manager
if {![llength [get_hw_servers -quiet]]} {connect_hw_server}
set pin_targets [get_hw_targets -quiet]
if {[llength $pin_targets] != 1} {error "Expected one connected JTAG target; connect the TE0725 XMOD and disconnect other programming targets."}
set pin_target [lindex $pin_targets 0]
current_hw_target $pin_target
if {![get_property IS_OPENED $pin_target]} {open_hw_target $pin_target}
set pin_devices [get_hw_devices -quiet xc7a100t*]
if {[llength $pin_devices] != 1} {error "Expected one TE0725 XC7A100T; check power and XMOD."}
set pin_device [lindex $pin_devices 0]
current_hw_device $pin_device
set_property PROGRAM.FILE [file join $pin_root images te0725_sdo_pin_test.bit] $pin_device
set_property PROBES.FILE [file join $pin_root images te0725_sdo_pin_test.ltx] $pin_device
set_property FULL_PROBES.FILE [file join $pin_root images te0725_sdo_pin_test.ltx] $pin_device
program_hw_devices $pin_device
refresh_hw_device $pin_device
if {[llength [get_hw_probes -quiet -of_objects [get_hw_ilas -of_objects $pin_device] -filter {NAME =~ *sdo_level*}]] != 1} {
    error "Pin-test probe missing; check the matching bitstream/LTX."
}
puts "SDO_PIN_TEST_PROGRAMMED: temporary SRAM program; flash unchanged."
puts "CS_N must now stay HIGH and SCLK must stay LOW; D2 follows SDO."
