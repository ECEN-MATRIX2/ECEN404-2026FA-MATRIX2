set adc_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $adc_root scripts create_project.tcl]
catch {close_sim}
launch_simulation -simset sim_1 -mode behavioral
add_wave /adc_test_tb/analog_code
add_wave /adc_test_tb/adc_raw
add_wave /adc_test_tb/adc_cs_n
add_wave /adc_test_tb/adc_sclk
add_wave /adc_test_tb/adc_sdo
add_wave /adc_test_tb/data_valid
add_wave /adc_test_tb/frame_error
add_wave /adc_test_tb/initialized
add_wave /adc_test_tb/sample_index
add_wave /adc_test_tb/frame_errors
run all
