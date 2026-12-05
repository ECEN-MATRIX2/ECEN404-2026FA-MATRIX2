set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]
set v [te_get_core vio]
set s [te_status]
if {$s&2} {error "ADC fault is latched; fix the input/ADC and run reset_fault.tcl."}
if {($s&184)!=184} {error "Wait for clock lock, ADC initialization, polarity qualification and stable RUN=0; then retry."}
te_write_control $v run_command 1
commit_hw_vio $v
after 15
set s [te_status]
if {!($s&1) || ($s&2)} {error "RUN requested but EN is not active; inspect status and ADC capture."}
puts "RUN=1: FastEN active; 100 kHz requests, 500 ns commutation intervals."
