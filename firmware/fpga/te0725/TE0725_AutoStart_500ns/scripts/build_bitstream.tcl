set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts create_project.tcl]
source [file join $te_root scripts source_signature.tcl]
te_check_stamp [file join $te_root build SIM_OK.txt] [te_source_signature $te_root]
if {[get_property TOP [get_filesets sources_1]] ne "te0725_top"} {error "Wrong synthesis top."}
file mkdir [file join $te_root images]
set te_stamp [file join $te_root images BUILD_OK.txt]
if {[file exists $te_stamp]} {file delete $te_stamp}
foreach ip {te0725_auto_ila te0725_auto_vio} {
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

set te_bit [file join $te_root images te0725_top.bit]
set te_mcs [file join $te_root images te0725_autostart.mcs]
write_cfgmem -force -format mcs -interface SPIx1 -size 32 -loadbit [list up 0x00000000 $te_bit] -file $te_mcs
te_write_stamp $te_stamp [te_source_signature $te_root]
set f [open [file join $te_root images IMAGE_CRC.tcldata] w]
set image_checks {}
foreach name {te0725_top.bit te0725_top.ltx te0725_autostart.mcs} {
    set h [open [file join $te_root images $name] rb]; set data [read $h]; close $h
    lappend image_checks $name [zlib crc32 $data]
}
puts $f $image_checks; close $f
puts "TE0725_AUTOSTART_BUILD_PASS"
puts "RAM: $te_bit"
puts "Flash: $te_mcs"
