# Run from Vivado Tcl Console; programs volatile FPGA RAM only.
set arty_root [file normalize [file join [file dirname [info script]] ..]]
set arty_bit [file join $arty_root prebuilt arty_z7_2v3v_fasten.bit]
if {![file exists $arty_bit]} {error "Missing $arty_bit; build this version first."}
open_hw_manager
if {[llength [get_hw_servers -quiet]] == 0} {connect_hw_server}
set arty_targets [get_hw_targets -quiet]
if {[llength $arty_targets] != 1} {error "Leave only the Arty programmer connected."}
current_hw_target [lindex $arty_targets 0]
if {![get_property IS_OPENED [current_hw_target]]} {open_hw_target}
set arty_device [get_hw_devices -quiet xc7z020*]
if {[llength $arty_device] != 1} {error "Expected exactly one Arty Z7-20."}
current_hw_device $arty_device
set_property PROGRAM.FILE $arty_bit $arty_device
set_property PROBES.FILE {} $arty_device
set_property FULL_PROBES.FILE {} $arty_device
puts "Programming RAM with: $arty_bit"
program_hw_devices $arty_device
refresh_hw_device $arty_device
puts "Check Hardware Manager confirms Programmed; this design contains no ILA."
