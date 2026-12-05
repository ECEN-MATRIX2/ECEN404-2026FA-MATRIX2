set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]
te_vio
set ila [te_core ila]
reset_hw_ila -reset_compare_values true $ila
set_property CONTROL.CAPTURE_MODE BASIC $ila
set_property CONTROL.TRIGGER_POSITION 0 $ila
set p [te_probe $ila sample_strobe]
set_property CAPTURE_COMPARE_VALUE eq1'b1 $p
run_hw_ila -trigger_now $ila
wait_on_hw_ila -timeout 1 $ila
set te_data [upload_hw_ila_data $ila]
file mkdir [file join $te_root captures]
set stem [file join $te_root captures adc_[clock seconds]]
write_hw_ila_data -force ${stem}.ila $te_data
write_hw_ila_data -force -csv_file ${stem}.csv $te_data
display_hw_ila_data $te_data
puts "Saved $stem.csv; right-click the adc_raw bus and use unsigned radix/analog waveform if desired."
