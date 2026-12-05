# Simulation runner revision 2: no debug IP in the simulation project.
# Vivado 2025.2 scans project IP XML even when USED_IN_SIMULATION is false;
# that scan failed in ipx::open_core before input_guard_tb could launch.
# The three testbenches exercise ordinary RTL and the ADC model only.
set te_root [file normalize [file join [file dirname [info script]] ..]]
proc te_run_autostart_simulations {root} {
    source [file join $root scripts tclstore_paths.tcl]
    source [file join $root scripts source_signature.tcl]
    set hw_xpr [file normalize [file join $root build te0725_autostart_500ns.xpr]]
    if {[current_project -quiet] ne ""} {
        set open_dir [file normalize [get_property DIRECTORY [current_project]]]
        set open_name [get_property NAME [current_project]]
        set open_xpr [file normalize [file join $open_dir ${open_name}.xpr]]
        if {$open_xpr ne $hw_xpr && $open_name ne "te0725_autostart_rtl_sim"} {
            error "Close the other project first, then source run_simulation.tcl again."
        }
    }
    file mkdir [file join $root build]
    set stamp [file join $root build SIM_OK.txt]
    if {[file exists $stamp]} {file delete $stamp}
    set signature [te_source_signature $root]
    catch {close_sim}
    if {[current_project -quiet] ne ""} {close_project}
    set sim_dir [file join $root build rtl_sim_[clock milliseconds]]
    create_project te0725_autostart_rtl_sim $sim_dir -part xc7a100tcsg324-2
    set_property target_language Verilog [current_project]
    set_property target_simulator XSim [current_project]
    foreach name {adc_bench_reader.v commutation_cell.v dab_mc_controller.v input_guard.v te0725_auto_core.v} {
        add_files -norecurse [file join $root rtl $name]
    }
    foreach name {ads7042_model.sv commutation_cell_tb.sv input_guard_tb.sv te0725_auto_tb.sv} {
        add_files -fileset sim_1 -norecurse [file join $root sim $name]
    }
    set_property top te0725_auto_core [get_filesets sources_1]
    set_property xsim.simulate.runtime 0ns [get_filesets sim_1]
    update_compile_order -fileset sources_1
    if {[llength [get_ips -all -quiet]]} {error "The RTL simulation project must contain no IP."}
    puts "TE0725_RTL_SIM_ONLY: no ILA/VIO IP; logs under $sim_dir"
    foreach top {commutation_cell_tb input_guard_tb te0725_auto_tb} {
        puts "TE0725_SIM_START: $top"
        set_property top $top [get_filesets sim_1]
        update_compile_order -fileset sim_1
        launch_simulation -mode behavioral
        run all
        set passed [get_value -radix unsigned /${top}/test_passed]
        if {$passed ne "1"} {error "$top failed; retain the simulation log."}
        puts "TE0725_SIM_PASS: $top"
        close_sim
    }
    if {[te_source_signature $root] ne $signature} {
        error "Sources changed during simulation; rerun before building."
    }
    close_project
    # Reopen the hardware project with its original top, constraints and IP.
    source [file join $root scripts create_project.tcl]
    te_write_stamp $stamp $signature
    puts "TE0725_AUTOSTART_ALL_SIMULATIONS_PASS"
}
te_run_autostart_simulations $te_root
