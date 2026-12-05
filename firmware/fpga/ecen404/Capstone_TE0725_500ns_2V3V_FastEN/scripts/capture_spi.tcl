set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]
set ila [te_get_core ila]
reset_hw_ila -reset_compare_values true $ila
set_property CONTROL.DATA_DEPTH 4096 $ila
set_property CONTROL.TRIGGER_POSITION 256 $ila
set_property CONTROL.CAPTURE_MODE ALWAYS $ila
set_property TRIGGER_COMPARE_VALUE {eq1'bF} [te_probe $ila adc_cs_n]
run_hw_ila $ila
set te_data [te_capture_display $te_root $ila spi]
puts {Continuous capture: each index is 10 ns; 500 ns = 50 points, 10 us = 1000 points.}
