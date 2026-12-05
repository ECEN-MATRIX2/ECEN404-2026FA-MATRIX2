set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]
set v [te_get_core vio]
te_write_control $v run_command 0
commit_hw_vio $v
after 15
set s [te_status]
if {$s&1} {error "EN did not go low after controlled stop."}
puts "RUN=0: controlled park complete; EN and gates LOW."
