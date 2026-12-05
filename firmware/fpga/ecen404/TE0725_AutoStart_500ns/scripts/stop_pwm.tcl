set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]

set v [te_vio]
te_write $v stop_command 1
commit_hw_vio $v
after 15
set s [te_status]
if {($s&1) || [te_read $v gates]!=0} {error "Stop verification failed."}
puts "STOP held: EN=0 and all eight gate outputs=0; cold boot will clear this debug hold."
