# Run after a capture only if Vivado opens a blank waveform pane.
if {![info exists te_data]} {error "Run a capture script first."}
display_hw_ila_data $te_data
set cfg [current_wave_config]
if {$cfg eq ""} {error "Click the Hardware Manager waveform tab, then retry."}
add_wave -into $cfg -radix unsigned {adc_raw frame_errors sample_index time_us}
add_wave -into $cfg -radix bin {status gates pwm_a pwm_b sample_strobe data_valid frame_error adc_cs_n_OBUF adc_sclk_OBUF sdo_sync run_command reset_command}
puts "Signals added; click Zoom Fit."
