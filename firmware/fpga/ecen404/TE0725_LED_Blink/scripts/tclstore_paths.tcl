# Session-only discovery helper for installed Vivado Tcl applications.
if {[info exists ::env(XILINX_VIVADO)]} {
    set te_store [file join $::env(XILINX_VIVADO) data XilinxTclStore]
    foreach te_dir [glob -nocomplain -type d [file join $te_store support *] [file join $te_store tclapp * *]] {
        if {[lsearch -exact $::auto_path $te_dir] < 0} {lappend ::auto_path $te_dir}
    }
}
