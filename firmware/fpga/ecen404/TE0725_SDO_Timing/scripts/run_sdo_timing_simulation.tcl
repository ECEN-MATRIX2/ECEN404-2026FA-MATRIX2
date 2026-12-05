set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts create_project.tcl]
foreach name {adc_bench_reader_legacy.v sdo_timing_tb.sv} {
    set f [file join $te_root checks $name]
    if {![llength [get_files -quiet $f]]} {add_files -fileset sim_1 -norecurse $f}
}
set te_prior_options [get_property xsim.simulate.xsim.more_options [get_filesets sim_1]]
set te_test_options [list -testplusarg "CAPTURE=[file join $te_root checks observed_sdo.mem]"]
# Explicit -value keeps the leading '-' in XSim options from being parsed
# as an option to set_property itself (Vivado Common 17-170).
set_property -name xsim.simulate.xsim.more_options -value $te_test_options -objects [get_filesets sim_1]
foreach top {sdo_capture_replay_tb sdo_timing_tb} {
    catch {close_sim}
    set_property top $top [get_filesets sim_1]
    update_compile_order -fileset sim_1
    launch_simulation -simset sim_1 -mode behavioral
    run all
    if {[get_value /${top}/test_passed] ne "1"} {error "$top did not pass; read simulation errors."}
}
close_sim
set_property -name xsim.simulate.xsim.more_options -value $te_prior_options -objects [get_filesets sim_1]
set_property top te0725_tb [get_filesets sim_1]
puts "TE0725_SDO_TIMING_TESTS_PASS"
