set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts tclstore_paths.tcl]
set te_name te0725_sdo_timing
set te_part xc7a100tcsg324-2
set te_xpr [file join $te_root build ${te_name}.xpr]
if {[current_project -quiet] ne ""} {
    set te_open [file normalize [file join [get_property DIRECTORY [current_project]] "[get_property NAME [current_project]].xpr"]]
    if {$te_open ne $te_xpr} {error "Close the current project before opening this TE0725 package."}
} elseif {[file exists $te_xpr]} {
    open_project $te_xpr
} else {
    if {![llength [get_parts -quiet $te_part]]} {error "Install Artix-7 support for $te_part."}
    create_project $te_name [file join $te_root build] -part $te_part
    set_property target_language Verilog [current_project]
}
if {[get_property PART [current_project]] ne $te_part} {error "Wrong device: expected $te_part."}
foreach te_file [glob [file join $te_root rtl *.v]] {
    if {![llength [get_files -quiet $te_file]]} {add_files -norecurse $te_file}
}
set te_xdc [file join $te_root constraints te0725.xdc]
if {![llength [get_files -quiet $te_xdc]]} {add_files -fileset constrs_1 -norecurse $te_xdc}
foreach te_file [glob [file join $te_root sim *.sv]] {
    if {![llength [get_files -quiet $te_file]]} {add_files -fileset sim_1 -norecurse $te_file}
}
# Set BOTH top modules on every invocation, including when reopening a project.
set_property top te0725_top [get_filesets sources_1]
set_property top te0725_tb [get_filesets sim_1]
set_property xsim.simulate.runtime 0ns [get_filesets sim_1]
if {![llength [get_ips -quiet te0725_control_ila]]} {
    create_ip -name ila -vendor xilinx.com -library ip -version 6.2 -module_name te0725_control_ila
    set te_cfg [list CONFIG.C_NUM_OF_PROBES 16 CONFIG.C_DATA_DEPTH 4096 CONFIG.C_EN_STRG_QUAL 1 \
        CONFIG.C_INPUT_PIPE_STAGES 0 CONFIG.ALL_PROBE_SAME_MU true CONFIG.ALL_PROBE_SAME_MU_CNT 2]
    set te_widths {12 1 1 1 8 8 1 1 1 1 1 32 32 1 1 32}
    for {set i 0} {$i<16} {incr i} {lappend te_cfg CONFIG.C_PROBE${i}_WIDTH [lindex $te_widths $i]}
    set_property -dict $te_cfg [get_ips te0725_control_ila]
}
if {![llength [get_ips -quiet te0725_control_vio]]} {
    create_ip -name vio -vendor xilinx.com -library ip -version 3.0 -module_name te0725_control_vio
    set_property -dict [list CONFIG.C_NUM_PROBE_IN 6 CONFIG.C_NUM_PROBE_OUT 2 \
        CONFIG.C_PROBE_IN0_WIDTH 12 CONFIG.C_PROBE_IN1_WIDTH 8 CONFIG.C_PROBE_IN2_WIDTH 8 \
        CONFIG.C_PROBE_IN3_WIDTH 32 CONFIG.C_PROBE_IN4_WIDTH 32 CONFIG.C_PROBE_IN5_WIDTH 32 \
        CONFIG.C_PROBE_OUT0_WIDTH 1 CONFIG.C_PROBE_OUT1_WIDTH 1 \
        CONFIG.C_PROBE_OUT0_INIT_VAL 0x0 CONFIG.C_PROBE_OUT1_INIT_VAL 0x0] [get_ips te0725_control_vio]
}
# Core testbenches exercise real SPI and control logic, without JTAG IP models.
foreach ip {te0725_control_ila te0725_control_vio} {
    set_property USED_IN_SIMULATION false [get_files -all *${ip}.xci]
}
update_compile_order -fileset sources_1
update_compile_order -fileset sim_1
puts "TE0725_PROJECT_READY: $te_xpr"
puts "Synthesis top: [get_property TOP [get_filesets sources_1]]"
puts "Simulation top: [get_property TOP [get_filesets sim_1]]"
