# Run after program_ram.tcl. Captures 4096 conversion frames (~204.8 ms).
set adc_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $adc_root scripts hardware_helpers.tcl]
set adc_ila [adc_get_ila]
reset_hw_ila -reset_compare_values true $adc_ila
set_property CONTROL.DATA_DEPTH 4096 $adc_ila
set_property CONTROL.TRIGGER_POSITION 0 $adc_ila
set_property CONTROL.CAPTURE_MODE BASIC $adc_ila
set_property CONTROL.CAPTURE_CONDITION AND $adc_ila
set_property CAPTURE_COMPARE_VALUE {eq1'b1} [adc_probe $adc_ila sample_strobe]
set_property TRIGGER_COMPARE_VALUE {eq1'b1} [adc_probe $adc_ila sample_strobe]
run_hw_ila $adc_ila
set adc_data [adc_show_capture $adc_root $adc_ila samples]
puts "Set adc_raw Radix to Unsigned Decimal and Waveform Style to Analog."
puts "Qualified capture: adjacent points are 50 us apart. Use time_us, not the nominal 100 MHz axis."
puts "Valid samples have data_valid=1 and frame_error=0; frame_errors should stay unchanged."
