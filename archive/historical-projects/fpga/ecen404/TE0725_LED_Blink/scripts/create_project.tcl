set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts tclstore_paths.tcl]
set te_project_name te0725_led_blink
set te_part xc7a100tcsg324-2
set te_xpr [file join $te_root build ${te_project_name}.xpr]
if {[current_project -quiet] ne ""} {
    set te_open_xpr [file normalize [file join [get_property DIRECTORY [current_project]] "[get_property NAME [current_project]].xpr"]]
    if {$te_open_xpr ne $te_xpr} {
        error "Another project is open; use File > Close Project before sourcing this script."
    }
} elseif {[file exists $te_xpr]} {
    open_project $te_xpr
} else {
    if {![llength [get_parts -quiet $te_part]]} {
        error "Install Vivado 7 Series / Artix-7 device support for $te_part."
    }
    create_project $te_project_name [file join $te_root build] -part $te_part
    set_property target_language Verilog [current_project]
    add_files [file join $te_root rtl te0725_led_blink.v]
    add_files -fileset constrs_1 [file join $te_root constraints te0725_led_blink.xdc]
    add_files -fileset sim_1 [file join $te_root sim te0725_led_blink_tb.sv]
    set_property top te0725_led_blink [get_filesets sources_1]
    set_property top te0725_led_blink_tb [get_filesets sim_1]
    set_property xsim.simulate.runtime 0ns [get_filesets sim_1]
    update_compile_order -fileset sources_1
    update_compile_order -fileset sim_1
}
if {[get_property PART [current_project]] ne $te_part} {error "Unexpected FPGA part in project."}
puts "LED project ready: $te_xpr"
