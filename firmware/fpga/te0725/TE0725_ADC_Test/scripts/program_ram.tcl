# Place this replacement in C:/FPGA/TE0725_ADC_Test/scripts/program_ram.tcl.
# Uses the existing ADC bitstream/probes; does not build or write startup flash.
set adc_root [file normalize [file join [file dirname [info script]] ..]]
foreach adc_file {te0725_adc_test.bit te0725_adc_test.ltx BUILD_OK.txt} {
    if {![file exists [file join $adc_root images $adc_file]]} {
        error "Missing $adc_file. Run scripts/build_bitstream.tcl successfully first."
    }
}
open_hw_manager
if {![llength [get_hw_servers -quiet]]} {connect_hw_server}
set adc_targets [get_hw_targets -quiet]
if {[llength $adc_targets] != 1} {
    error "Expected one connected JTAG target; connect the TE0725 XMOD and disconnect other programming targets."
}
set adc_target [lindex $adc_targets 0]
current_hw_target $adc_target
if {![get_property IS_OPENED $adc_target]} {open_hw_target $adc_target}
set adc_devices [get_hw_devices -quiet xc7a100t*]
if {[llength $adc_devices] != 1} {error "Expected one XC7A100T; check target, carrier power and XMOD."}
set adc_device [lindex $adc_devices 0]
current_hw_device $adc_device
set_property PROGRAM.FILE [file join $adc_root images te0725_adc_test.bit] $adc_device
set_property PROBES.FILE [file join $adc_root images te0725_adc_test.ltx] $adc_device
set_property FULL_PROBES.FILE [file join $adc_root images te0725_adc_test.ltx] $adc_device
program_hw_devices $adc_device
refresh_hw_device $adc_device
set adc_ilas [get_hw_ilas -quiet -of_objects $adc_device]
if {[llength $adc_ilas] != 1} {error "Expected one ADC ILA. Check matching .bit/.ltx files and the 100 MHz clock."}
puts "TE0725_ADC_PROGRAMMED: D2 is a heartbeat; use capture_samples.tcl for measurements."
puts "FPGA SRAM only was programmed. The existing flash image was not changed."