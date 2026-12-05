set pin_root [file normalize [file join [file dirname [info script]] ..]]
if {[info exists ::env(XILINX_VIVADO)]} {
    set pin_store [file join $::env(XILINX_VIVADO) data XilinxTclStore]
    foreach pin_dir [glob -nocomplain -type d [file join $pin_store support *] [file join $pin_store tclapp * *]] {
        if {[lsearch -exact $::auto_path $pin_dir] < 0} {lappend ::auto_path $pin_dir}
    }
}
set pin_name te0725_sdo_pin_test
set pin_xpr [file join $pin_root build ${pin_name}.xpr]
if {[current_project -quiet] ne ""} {
    set pin_open [file normalize [file join [get_property DIRECTORY [current_project]] "[get_property NAME [current_project]].xpr"]]
    if {$pin_open ne $pin_xpr} {error "Close the other project, then source this script again."}
} elseif {[file exists $pin_xpr]} {
    open_project $pin_xpr
} else {
    create_project $pin_name [file join $pin_root build] -part xc7a100tcsg324-2
    set_property target_language Verilog [current_project]
    add_files [file join $pin_root rtl te0725_sdo_pin_test.v]
    add_files -fileset constrs_1 [file join $pin_root constraints te0725_sdo_pin_test.xdc]
    set_property top te0725_sdo_pin_test [get_filesets sources_1]
}
if {[get_property PART [current_project]] ne "xc7a100tcsg324-2"} {error "Wrong part."}
if {![llength [get_ips -quiet sdo_pin_ila]]} {
    create_ip -name ila -vendor xilinx.com -library ip -version 6.2 -module_name sdo_pin_ila
    set_property -dict [list CONFIG.C_NUM_OF_PROBES {2} CONFIG.C_DATA_DEPTH {1024} \
        CONFIG.C_EN_STRG_QUAL {0} CONFIG.C_INPUT_PIPE_STAGES {0} \
        CONFIG.C_PROBE0_WIDTH {1} CONFIG.C_PROBE1_WIDTH {32}] [get_ips sdo_pin_ila]
}
update_compile_order -fileset sources_1
puts "SDO pin-test project ready. CS_N=HIGH, SCLK=LOW, all gates disabled."
