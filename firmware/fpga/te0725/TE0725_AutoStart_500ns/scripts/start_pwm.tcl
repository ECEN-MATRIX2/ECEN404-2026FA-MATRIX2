set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]

set v [te_vio]
if {[te_read $v status]&2} {error "Fault is latched; fix its cause before reset/restart."}
te_write $v stop_command 0
commit_hw_vio $v
after 15
te_status
puts "Debug STOP released; automatic start waits for qualified input."
