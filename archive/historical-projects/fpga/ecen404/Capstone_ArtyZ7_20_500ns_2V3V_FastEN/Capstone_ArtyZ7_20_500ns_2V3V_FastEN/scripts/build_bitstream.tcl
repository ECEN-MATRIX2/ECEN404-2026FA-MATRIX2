set root [file dirname [file dirname [file join [pwd] [info script]]]]
if {[current_project -quiet] eq ""} {source [file join $root scripts create_project.tcl]}
if {[get_property NAME [current_project]] ne "arty_2v3v_fasten" ||
    [get_property PART [current_project]] ne "xc7z020clg400-1"} {
    error "Open the 2V3V FastEN Arty Z7-20 project before rebuilding."
}
reset_run synth_1
launch_runs synth_1 -jobs 4
wait_on_run synth_1
if {[get_property PROGRESS [get_runs synth_1]] ne "100%"} {error "Synthesis failed."}
launch_runs impl_1 -to_step write_bitstream -jobs 4
wait_on_run impl_1
if {[get_property PROGRESS [get_runs impl_1]] ne "100%"} {error "Implementation failed."}
open_run impl_1
report_timing_summary -file [file join $root build timing_summary.txt]
report_drc -file [file join $root build drc.txt]
foreach delay_type {max min} {
    if {[llength [get_timing_paths -quiet -delay_type $delay_type -slack_lesser_than 0 -max_paths 1]]} {
        error "Timing failed ($delay_type); inspect build/timing_summary.txt."
    }
}
if {[llength [get_drc_violations -quiet -filter {SEVERITY == Error}]]} {
    error "DRC errors remain; inspect build/drc.txt."
}
set bitfile [file join $root build arty_2v3v_fasten.runs impl_1 arty_z7_top.bit]
if {![file exists $bitfile]} {error "Bitstream was not generated."}
file mkdir [file join $root prebuilt]
file copy -force $bitfile [file join $root prebuilt arty_z7_2v3v_fasten.bit]
puts "ARTY_2V3V_FASTEN_BUILD_PASS"
puts "RAM programming bitstream: [file join $root prebuilt arty_z7_2v3v_fasten.bit]"

