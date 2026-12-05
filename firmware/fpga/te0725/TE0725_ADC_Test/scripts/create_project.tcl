set adc_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $adc_root scripts tclstore_paths.tcl]
set adc_name te0725_adc_test
set adc_part xc7a100tcsg324-2
set adc_xpr [file join $adc_root build ${adc_name}.xpr]
if {[current_project -quiet] ne ""} {
    set adc_open [file normalize [file join [get_property DIRECTORY [current_project]] "[get_property NAME [current_project]].xpr"]]
    if {$adc_open ne $adc_xpr} {error "Use File > Close Project, then source this script again."}
} elseif {[file exists $adc_xpr]} {
    open_project $adc_xpr
} else {
    if {![llength [get_parts -quiet $adc_part]]} {error "Install Artix-7 device support for $adc_part."}
    create_project $adc_name [file join $adc_root build] -part $adc_part
    set_property target_language Verilog [current_project]
    add_files [glob [file join $adc_root rtl *.v]]
    add_files -fileset constrs_1 [file join $adc_root constraints te0725_adc_test.xdc]
    add_files -fileset sim_1 [glob [file join $adc_root sim *.sv]]
    set_property top te0725_adc_test [get_filesets sources_1]
    set_property top adc_test_tb [get_filesets sim_1]
    set_property xsim.simulate.runtime 0ns [get_filesets sim_1]
}
if {[get_property PART [current_project]] ne $adc_part} {error "Wrong FPGA part in ADC project."}
if {![llength [get_ips -quiet adc_test_ila]]} {
    create_ip -name ila -vendor xilinx.com -library ip -version 6.2 -module_name adc_test_ila
    set_property -dict [list CONFIG.C_NUM_OF_PROBES {11} CONFIG.C_DATA_DEPTH {4096} \
        CONFIG.C_EN_STRG_QUAL {1} CONFIG.C_INPUT_PIPE_STAGES {0} \
        CONFIG.ALL_PROBE_SAME_MU {true} CONFIG.ALL_PROBE_SAME_MU_CNT {2} \
        CONFIG.C_PROBE0_WIDTH {12} CONFIG.C_PROBE1_WIDTH {1} \
        CONFIG.C_PROBE2_WIDTH {1} CONFIG.C_PROBE3_WIDTH {1} CONFIG.C_PROBE4_WIDTH {1} \
        CONFIG.C_PROBE5_WIDTH {32} CONFIG.C_PROBE6_WIDTH {32} CONFIG.C_PROBE7_WIDTH {32} \
        CONFIG.C_PROBE8_WIDTH {1} CONFIG.C_PROBE9_WIDTH {1} CONFIG.C_PROBE10_WIDTH {1}] \
        [get_ips adc_test_ila]
}
# The testbench exercises the real ADC reader/core without simulating JTAG IP.
set_property USED_IN_SIMULATION false [get_files -all *adc_test_ila.xci]
update_compile_order -fileset sources_1
update_compile_order -fileset sim_1
puts "ADC project ready: $adc_xpr"
