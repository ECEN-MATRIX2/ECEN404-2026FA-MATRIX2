set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]
set v [te_get_core vio]
te_write_control $v run_command 0
te_write_control $v reset_command 1
commit_hw_vio $v
after 5
te_write_control $v reset_command 0
commit_hw_vio $v
after 25
set s [te_status]
if {$s&2} {error "Fault returned after reset; inspect the ADC/input before starting."}
puts "Reset complete; RUN remains OFF."
