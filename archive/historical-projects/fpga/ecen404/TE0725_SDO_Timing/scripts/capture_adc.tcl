set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]
set ila [te_get_core ila]
reset_hw_ila -reset_compare_values true $ila
set_property CONTROL.DATA_DEPTH 4096 $ila
set_property CONTROL.TRIGGER_POSITION 0 $ila
set_property CONTROL.CAPTURE_MODE BASIC $ila
set_property CONTROL.CAPTURE_CONDITION AND $ila
set_property CAPTURE_COMPARE_VALUE {eq1'b1} [te_probe $ila sample_strobe]
set_property TRIGGER_COMPARE_VALUE {eq1'b1} [te_probe $ila sample_strobe]
run_hw_ila $ila
set te_data [te_capture_display $te_root $ila adc]
puts {ADC capture: adjacent frames are 50 us apart; use time_us. Raw codes about 2257..3385 for 2..3 V.}
