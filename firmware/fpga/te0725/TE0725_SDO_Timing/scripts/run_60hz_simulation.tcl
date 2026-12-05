set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts create_project.tcl]
catch {close_sim}
set_property top te0725_60hz_tb [get_filesets sim_1]
update_compile_order -fileset sim_1
launch_simulation -simset sim_1 -mode behavioral
run all
set te_pass [get_value /te0725_60hz_tb/test_passed]
# Restore the main regression top explicitly for the next launch.
set_property top te0725_tb [get_filesets sim_1]
if {$te_pass ne "1"} {error "60 Hz regression did not pass."}
puts "TE0725_60HZ_SIM_PASS"
