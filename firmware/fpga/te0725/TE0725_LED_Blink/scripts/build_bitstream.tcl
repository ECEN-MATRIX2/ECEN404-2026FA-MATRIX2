set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts create_project.tcl]
if {[get_property TOP [get_filesets sources_1]] ne "te0725_led_blink"} {
    error "Unexpected top module; restore te0725_led_blink before building."
}
reset_run synth_1
launch_runs synth_1 -jobs 2
wait_on_run synth_1
if {[get_property PROGRESS [get_runs synth_1]] ne "100%"} {error "Synthesis failed; do not program an old file."}
launch_runs impl_1 -to_step write_bitstream -jobs 2
wait_on_run impl_1
if {[get_property PROGRESS [get_runs impl_1]] ne "100%"} {error "Implementation failed; do not program an old file."}
open_run impl_1
report_timing_summary -file [file join $te_root build timing_summary.txt]
report_drc -file [file join $te_root build drc.txt]
report_io -file [file join $te_root build io_report.txt]
foreach te_delay {max min} {
    set te_paths [get_timing_paths -quiet -delay_type $te_delay -max_paths 1]
    if {![llength $te_paths]} {error "No $te_delay timing path was found; review timing constraints."}
    if {[get_property SLACK [lindex $te_paths 0]] < 0} {error "$te_delay timing failed; do not program this build."}
}
if {[llength [get_drc_violations -quiet -filter {SEVERITY == Error}]]} {
    error "DRC errors remain; do not program this build."
}
set te_run_bit [file join [get_property DIRECTORY [get_runs impl_1]] te0725_led_blink.bit]
if {![file exists $te_run_bit]} {error "Build did not produce a bitstream."}
file mkdir [file join $te_root images]
set te_bit [file join $te_root images te0725_led_blink.bit]
set te_mcs [file join $te_root images te0725_led_blink.mcs]
file copy -force $te_run_bit $te_bit
write_cfgmem -force -format mcs -interface SPIx4 -size 32 -loadbit [list up 0x00000000 $te_bit] -file $te_mcs
puts "TE0725_LED_BUILD_PASS"
puts "Temporary FPGA file: $te_bit"
puts "Persistent flash file: $te_mcs"
