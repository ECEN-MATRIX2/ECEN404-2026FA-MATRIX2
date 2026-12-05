set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts create_project.tcl]
if {[get_property TOP [get_filesets sources_1]] ne "te0725_top"} {error "Wrong synthesis top."}
file mkdir [file join $te_root images]
set te_stamp [file join $te_root images BUILD_OK.txt]
if {[file exists $te_stamp]} {file delete $te_stamp}
foreach ip {te0725_control_ila te0725_control_vio} {
    generate_target all [get_ips $ip]
    if {![llength [get_runs -quiet ${ip}_synth_1]]} {create_ip_run [get_files -all *${ip}.xci]}
    if {[get_property PROGRESS [get_runs ${ip}_synth_1]] ne "100%"} {
        reset_run ${ip}_synth_1
        launch_runs ${ip}_synth_1 -jobs 2
        wait_on_run ${ip}_synth_1
        if {[get_property PROGRESS [get_runs ${ip}_synth_1]] ne "100%"} {error "$ip synthesis failed."}
    }
}
reset_run synth_1
launch_runs synth_1 -jobs 2
wait_on_run synth_1
if {[get_property PROGRESS [get_runs synth_1]] ne "100%"} {error "Synthesis failed."}
launch_runs impl_1 -to_step write_bitstream -jobs 2
wait_on_run impl_1
if {[get_property PROGRESS [get_runs impl_1]] ne "100%"} {error "Implementation failed."}
open_run impl_1
report_timing_summary -file [file join $te_root build timing_summary.txt]
report_drc -file [file join $te_root build drc.txt]
report_io -file [file join $te_root build io_report.txt]
report_utilization -file [file join $te_root build utilization.txt]
foreach dt {max min} {
    set paths [get_timing_paths -quiet -delay_type $dt -max_paths 1]
    if {![llength $paths] || [get_property SLACK [lindex $paths 0]] < 0} {error "$dt timing failed."}
}
if {[llength [get_drc_violations -quiet -filter {SEVERITY == Error}]]} {error "DRC errors remain."}
file copy -force [file join [get_property DIRECTORY [get_runs impl_1]] te0725_top.bit] [file join $te_root images te0725_top.bit]
write_debug_probes -force [file join $te_root images te0725_top.ltx]
set f [open $te_stamp w]
puts $f "TE0725_FASTEN_BUILD_PASS"
puts $f "Part: [get_property PART [current_project]]"
puts $f "Built: [clock format [clock seconds]]"
close $f
puts "TE0725_FASTEN_BUILD_PASS"
puts "RAM image: [file join $te_root images te0725_top.bit]"
