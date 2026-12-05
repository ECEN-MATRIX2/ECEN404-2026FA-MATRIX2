# Run in the existing Vivado Hardware Manager session with the FastEN image.
# Captures a rejected ADC frame; does not reprogram, reset, or enable PWM.
set te_diag_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_diag_root scripts hardware_helpers.tcl]
source [file join [file dirname [info script]] summarize_frame.tcl]
set te_diag_status [te_status]
set te_diag_run [get_property OUTPUT_VALUE [te_probe [te_get_core vio] run_command]]
if {($te_diag_status & 1) || ![regexp -nocase {^(0x)?0+$} $te_diag_run]} {
    error "Set RUN OFF with stop_pwm.tcl and confirm EN=0 before capturing."
}
set te_diag_ila [te_get_core ila]
# Match the scalar pulse, not the similarly named frame_errors counter.
set te_diag_error [get_hw_probes -quiet -of_objects $te_diag_ila -filter {NAME =~ *frame_error}]
if {[llength $te_diag_error] != 1} {
    error "Could not uniquely find frame_error; use the matching FastEN .bit/.ltx."
}
# The reset selects basic triggering, one window, maximum depth, continuous
# storage and don't-care probe values. TRIGGER_MODE is read-only on this core.
reset_hw_ila -reset_compare_values true $te_diag_ila
if {[get_property CONTROL.DATA_DEPTH $te_diag_ila] != 4096} {
    error "Expected the 4096-sample FastEN ILA. Check the programmed .bit and .ltx."
}
set_property CONTROL.TRIGGER_POSITION 2048 $te_diag_ila
set_property TRIGGER_COMPARE_VALUE {eq1'b1} $te_diag_error
puts "Waiting for a rejected frame; keep the input signal ON and RUN OFF."
run_hw_ila $te_diag_ila
# Vivado specifies this timeout in minutes: 0.1 minute = 6 seconds.
if {[catch {wait_on_hw_ila -timeout 0.1 $te_diag_ila} te_diag_wait_error]} {
    error "Capture did not complete: $te_diag_wait_error"
}
set te_data [upload_hw_ila_data $te_diag_ila]
file mkdir [file join $te_diag_root captures]
set te_diag_stem [file join $te_diag_root captures "failed_frame_[clock milliseconds]"]
write_hw_ila_data -csv_file ${te_diag_stem}.csv $te_data
puts "FAILED_FRAME_CSV: ${te_diag_stem}.csv"
write_hw_ila_data ${te_diag_stem}.ila $te_data
te_summarize_failed_frame ${te_diag_stem}.csv 2048 6
te_status
puts {To open the frozen waveform later in this session: display_hw_ila_data $te_data}
