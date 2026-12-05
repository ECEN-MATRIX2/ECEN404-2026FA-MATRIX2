set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts tclstore_paths.tcl]
set te_name te0725_autostart_500ns
set te_part xc7a100tcsg324-2
set te_xpr [file join $te_root build ${te_name}.xpr]
if {[current_project -quiet] ne ""} {
    set te_open [file normalize [file join [get_property DIRECTORY [current_project]] "[get_property NAME [current_project]].xpr"]]
    if {$te_open ne $te_xpr} {error "Close the other project with close_project, then source this script again."}
} elseif {[file exists $te_xpr]} {
    open_project $te_xpr
} else {
    create_project $te_name [file join $te_root build] -part $te_part
    set_property target_language Verilog [current_project]
}
if {[get_property PART [current_project]] ne $te_part} {error "Wrong FPGA part; expected $te_part."}
foreach f [glob [file join $te_root rtl *.v]] {
    if {![llength [get_files -quiet $f]]} {add_files -norecurse $f}
}
set f [file join $te_root constraints te0725.xdc]
if {![llength [get_files -quiet $f]]} {add_files -fileset constrs_1 -norecurse $f}
foreach f [glob [file join $te_root sim *.sv]] {
    if {![llength [get_files -quiet $f]]} {add_files -fileset sim_1 -norecurse $f}
}
set_property top te0725_top [get_filesets sources_1]
set_property top te0725_auto_tb [get_filesets sim_1]
set_property xsim.simulate.runtime 0ns [get_filesets sim_1]
if {![llength [get_ips -quiet te0725_auto_ila]]} {
    create_ip -name ila -vendor xilinx.com -library ip -version 6.2 -module_name te0725_auto_ila
    set cfg [list CONFIG.C_NUM_OF_PROBES 18 CONFIG.C_DATA_DEPTH 4096 CONFIG.C_EN_STRG_QUAL 1 \
        CONFIG.C_INPUT_PIPE_STAGES 0 CONFIG.ALL_PROBE_SAME_MU true CONFIG.ALL_PROBE_SAME_MU_CNT 2]
    set widths {12 1 1 1 8 8 1 1 1 1 1 32 32 1 1 32 8 4}
    for {set i 0} {$i<18} {incr i} {lappend cfg CONFIG.C_PROBE${i}_WIDTH [lindex $widths $i]}
    set_property -dict $cfg [get_ips te0725_auto_ila]
}
if {![llength [get_ips -quiet te0725_auto_vio]]} {
    create_ip -name vio -vendor xilinx.com -library ip -version 3.0 -module_name te0725_auto_vio
    set cfg [list CONFIG.C_NUM_PROBE_IN 8 CONFIG.C_NUM_PROBE_OUT 2 \
        CONFIG.C_PROBE_OUT0_WIDTH 1 CONFIG.C_PROBE_OUT1_WIDTH 1 \
        CONFIG.C_PROBE_OUT0_INIT_VAL 0x0 CONFIG.C_PROBE_OUT1_INIT_VAL 0x0]
    set widths {12 8 8 32 32 32 8 32}
    for {set i 0} {$i<8} {incr i} {lappend cfg CONFIG.C_PROBE_IN${i}_WIDTH [lindex $widths $i]}
    set_property -dict $cfg [get_ips te0725_auto_vio]
}
foreach ip {te0725_auto_ila te0725_auto_vio} {
    set_property USED_IN_SIMULATION false [get_files -all *${ip}.xci]
}
update_compile_order -fileset sources_1
update_compile_order -fileset sim_1
puts "TE0725_AUTOSTART_PROJECT_READY: $te_xpr"
puts "Synthesis top: [get_property TOP [get_filesets sources_1]]"
puts "Simulation top: [get_property TOP [get_filesets sim_1]]"
