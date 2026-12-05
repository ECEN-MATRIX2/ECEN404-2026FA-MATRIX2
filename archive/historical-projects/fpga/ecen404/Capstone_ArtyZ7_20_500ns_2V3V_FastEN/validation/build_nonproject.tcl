set root [file normalize [file join [file dirname [info script]] ..]]
read_verilog [glob [file join $root rtl *.v]]
read_xdc [file join $root constraints arty_z7_20.xdc]
synth_design -top arty_z7_top -part xc7z020clg400-1
opt_design
place_design
route_design
report_timing_summary -file [file join $root validation timing_summary.txt]
report_drc -file [file join $root validation drc.txt]
foreach dt {max min} {
    if {[llength [get_timing_paths -quiet -delay_type $dt -slack_lesser_than 0 -max_paths 1]]} {error "Timing failed"}
}
file mkdir [file join $root prebuilt]
write_bitstream -force [file join $root prebuilt arty_z7_2v3v_fasten.bit]
puts ARTY_2V3V_FASTEN_BUILD_PASS
