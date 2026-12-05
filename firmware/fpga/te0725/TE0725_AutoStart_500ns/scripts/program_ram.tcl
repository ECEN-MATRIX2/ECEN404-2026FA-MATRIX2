set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]

te_check_images $te_root
set d [te_connect]
set_property PROGRAM.FILE [file join $te_root images te0725_top.bit] $d
set_property PROBES.FILE [file join $te_root images te0725_top.ltx] $d
set_property FULL_PROBES.FILE [file join $te_root images te0725_top.ltx] $d
puts "AUTOSTART IMAGE: PWM/EN will start after input qualification; power stage must be disconnected for this bench test."
program_hw_devices $d
refresh_hw_device $d
after 300
te_status
