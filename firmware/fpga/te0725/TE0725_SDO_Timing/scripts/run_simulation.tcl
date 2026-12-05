set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts create_project.tcl]
catch {close_sim}
set_property top te0725_tb [get_filesets sim_1]
update_compile_order -fileset sim_1
launch_simulation -simset sim_1 -mode behavioral
run all
if {[get_value /te0725_tb/test_passed] ne "1"} {error "TE0725 regression did not pass; read simulation errors."}
puts "TE0725_SIM_PASS"
