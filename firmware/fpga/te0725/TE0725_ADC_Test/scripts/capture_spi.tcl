# Full-rate capture around a CS falling edge, to inspect one SPI transaction.
set adc_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $adc_root scripts hardware_helpers.tcl]
set adc_ila [adc_get_ila]
reset_hw_ila -reset_compare_values true $adc_ila
set_property CONTROL.DATA_DEPTH 4096 $adc_ila
set_property CONTROL.TRIGGER_POSITION 256 $adc_ila
set_property CONTROL.CAPTURE_MODE ALWAYS $adc_ila
set_property TRIGGER_COMPARE_VALUE {eq1'bF} [adc_probe $adc_ila adc_cs_n]
run_hw_ila $adc_ila
set adc_data [adc_show_capture $adc_root $adc_ila spi]
puts "Full-rate capture: one point per 10 ns; zoom around CS falling."
puts "Normal frame: 16 SCLK pulses at 5 MHz, CS low 3.3 us, then high 46.7 us."
puts "sdo_sync is the FPGA's synchronized input, delayed relative to the physical SDO pin."
