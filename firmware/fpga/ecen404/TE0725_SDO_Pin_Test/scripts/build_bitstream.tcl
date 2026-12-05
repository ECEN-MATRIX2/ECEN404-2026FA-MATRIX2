source [file join [file dirname [info script]] create_project.tcl]
file mkdir [file join $pin_root images]
set pin_stamp [file join $pin_root images BUILD_OK.txt]
if {[file exists $pin_stamp]} {file delete $pin_stamp}
generate_target all [get_ips sdo_pin_ila]
if {![llength [get_runs -quiet sdo_pin_ila_synth_1]]} {
    create_ip_run [get_files -all *sdo_pin_ila.xci]
}
if {[get_property PROGRESS [get_runs sdo_pin_ila_synth_1]] ne "100%"} {
    reset_run sdo_pin_ila_synth_1
    launch_runs sdo_pin_ila_synth_1 -jobs 2
    wait_on_run sdo_pin_ila_synth_1
    if {[get_property PROGRESS [get_runs sdo_pin_ila_synth_1]] ne "100%"} {error "ILA build failed."}
}
reset_run synth_1
launch_runs synth_1 -jobs 2
wait_on_run synth_1
if {[get_property PROGRESS [get_runs synth_1]] ne "100%"} {error "Synthesis failed."}
launch_runs impl_1 -to_step write_bitstream -jobs 2
wait_on_run impl_1
if {[get_property PROGRESS [get_runs impl_1]] ne "100%"} {error "Bitstream build failed."}
open_run impl_1
report_timing_summary -file [file join $pin_root build timing_summary.txt]
report_drc -file [file join $pin_root build drc.txt]
report_io -file [file join $pin_root build io_report.txt]
foreach pin_delay {max min} {
    set pin_paths [get_timing_paths -quiet -delay_type $pin_delay -max_paths 1]
    if {![llength $pin_paths] || [get_property SLACK [lindex $pin_paths 0]] < 0} {error "$pin_delay timing failed."}
}
if {[llength [get_drc_violations -quiet -filter {SEVERITY == Error}]]} {error "Implementation DRC error."}
file copy -force [file join [get_property DIRECTORY [get_runs impl_1]] te0725_sdo_pin_test.bit] \
    [file join $pin_root images te0725_sdo_pin_test.bit]
write_debug_probes -force [file join $pin_root images te0725_sdo_pin_test.ltx]
set pin_f [open $pin_stamp w]
puts $pin_f "TE0725_SDO_PIN_TEST_BUILD_PASS"
puts $pin_f "Built [clock format [clock seconds]] for [get_property PART [current_project]]"
close $pin_f
puts "TE0725_SDO_PIN_TEST_BUILD_PASS"
