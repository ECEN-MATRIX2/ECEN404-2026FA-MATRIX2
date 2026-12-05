set adc_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $adc_root scripts create_project.tcl]
if {[get_property TOP [get_filesets sources_1]] ne "te0725_adc_test"} {error "Wrong top module."}
# Remove only this project's success marker before a new attempt.
set adc_stamp [file join $adc_root images BUILD_OK.txt]
if {[file exists $adc_stamp]} {file delete $adc_stamp}
generate_target all [get_ips adc_test_ila]
if {![llength [get_runs -quiet adc_test_ila_synth_1]]} {
    create_ip_run [get_files -all *adc_test_ila.xci]
}
if {[get_property PROGRESS [get_runs adc_test_ila_synth_1]] ne "100%"} {
    reset_run adc_test_ila_synth_1
    launch_runs adc_test_ila_synth_1 -jobs 2
    wait_on_run adc_test_ila_synth_1
    if {[get_property PROGRESS [get_runs adc_test_ila_synth_1]] ne "100%"} {error "ILA synthesis failed."}
}
reset_run synth_1
launch_runs synth_1 -jobs 2
wait_on_run synth_1
if {[get_property PROGRESS [get_runs synth_1]] ne "100%"} {error "Synthesis failed."}
launch_runs impl_1 -to_step write_bitstream -jobs 2
wait_on_run impl_1
if {[get_property PROGRESS [get_runs impl_1]] ne "100%"} {error "Implementation/bitstream failed."}
open_run impl_1
report_timing_summary -file [file join $adc_root build timing_summary.txt]
report_drc -file [file join $adc_root build drc.txt]
report_io -file [file join $adc_root build io_report.txt]
report_utilization -file [file join $adc_root build utilization.txt]
foreach adc_delay {max min} {
    set adc_paths [get_timing_paths -quiet -delay_type $adc_delay -max_paths 1]
    if {![llength $adc_paths]} {error "No $adc_delay timing paths found."}
    if {[get_property SLACK [lindex $adc_paths 0]] < 0} {error "$adc_delay timing failed."}
}
if {[llength [get_drc_violations -quiet -filter {SEVERITY == Error}]]} {error "DRC errors remain."}
file mkdir [file join $adc_root images]
set adc_bit [file join $adc_root images te0725_adc_test.bit]
set adc_ltx [file join $adc_root images te0725_adc_test.ltx]
file copy -force [file join [get_property DIRECTORY [get_runs impl_1]] te0725_adc_test.bit] $adc_bit
write_debug_probes -force $adc_ltx
set adc_f [open $adc_stamp w]
puts $adc_f "TE0725_ADC_BUILD_PASS"
puts $adc_f "Part: [get_property PART [current_project]]"
puts $adc_f "Built: [clock format [clock seconds]]"
close $adc_f
puts "TE0725_ADC_BUILD_PASS"
puts "Bitstream: $adc_bit"
puts "Matching ILA probes: $adc_ltx"
