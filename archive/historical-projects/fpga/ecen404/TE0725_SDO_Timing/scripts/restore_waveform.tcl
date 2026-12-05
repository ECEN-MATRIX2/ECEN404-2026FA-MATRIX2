# Run after a capture only if Vivado opens a blank waveform pane.
if {![info exists te_data]} {error "Run a capture script first."}
set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]
set te_restore_ila [te_get_core ila]
# Resolve names from this ILA rather than assuming RTL names: the same signals
# also connected to VIO can appear here as adc_raw_1, status_1, etc.
set te_restore_names {}
foreach te_restore_probe [get_hw_probes -of_objects $te_restore_ila] {
    set te_restore_name [get_property NAME $te_restore_probe]
    regsub {\[[0-9]+(:[0-9]+)?\]$} $te_restore_name {} te_restore_name
    lappend te_restore_names $te_restore_name
}
if {![llength $te_restore_names]} {error "No ILA probes found; check the matching .bit/.ltx."}
display_hw_ila_data $te_data
set cfg [current_wave_config]
if {$cfg eq ""} {error "Click the Hardware Manager waveform tab, then retry."}
foreach te_restore_name $te_restore_names {
    set te_restore_radix bin
    if {[regexp {(^|/)(adc_raw|frame_errors|sample_index|time_us)(_[0-9]+)?$} $te_restore_name]} {
        set te_restore_radix unsigned
    }
    add_wave -into $cfg -radix $te_restore_radix [list $te_restore_name]
}
puts "Signals added; click Zoom Fit."
