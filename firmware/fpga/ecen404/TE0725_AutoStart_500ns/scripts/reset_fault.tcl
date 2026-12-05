set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]

set v [te_vio]
te_write $v stop_command 1
te_write $v reset_command 1
commit_hw_vio $v
after 5
te_write $v reset_command 0
commit_hw_vio $v
after 300
set s [te_status]
if {$s&2} {error "Fault returned; inspect the reported reason. Debug STOP remains held."}
puts "Reset complete with debug STOP held; start_pwm.tcl releases it when ready."
