set te_root [file normalize [file join [file dirname [info script]] ..]]
foreach f {te0725_top.bit te0725_top.ltx BUILD_OK.txt} {
    if {![file exists [file join $te_root images $f]]} {error "Missing $f; run build_bitstream.tcl first."}
}
open_hw_manager
if {![llength [get_hw_servers -quiet]]} {connect_hw_server}
set targets [get_hw_targets -quiet]
if {[llength $targets]!=1} {error "Connect only the TE0725 JTAG target."}
set target [lindex $targets 0]
current_hw_target $target
if {![get_property IS_OPENED $target]} {open_hw_target $target}
set devices [get_hw_devices -quiet xc7a100t*]
if {[llength $devices]!=1} {error "Expected one XC7A100T; check carrier power/XMOD."}
set te_device [lindex $devices 0]
current_hw_device $te_device
set_property PROGRAM.FILE [file join $te_root images te0725_top.bit] $te_device
set_property PROBES.FILE [file join $te_root images te0725_top.ltx] $te_device
set_property FULL_PROBES.FILE [file join $te_root images te0725_top.ltx] $te_device
program_hw_devices $te_device
refresh_hw_device $te_device
source [file join $te_root scripts hardware_helpers.tcl]
set te_vio [te_get_core vio]
te_write_control $te_vio run_command 0
te_write_control $te_vio reset_command 0
commit_hw_vio $te_vio
after 25
puts "TE0725_SDO_TIMING_PROGRAMMED: RUN=0, outputs disabled; RAM only."
te_status
