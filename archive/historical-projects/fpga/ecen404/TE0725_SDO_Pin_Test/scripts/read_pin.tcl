set pin_root [file normalize [file join [file dirname [info script]] ..]]
set pin_devices [get_hw_devices -quiet xc7a100t*]
if {[llength $pin_devices] != 1} {error "Program the pin-test image first."}
set pin_ilas [get_hw_ilas -quiet -of_objects [lindex $pin_devices 0]]
if {[llength $pin_ilas] != 1} {error "Expected one pin-test ILA."}
set pin_ila [lindex $pin_ilas 0]
if {[llength [get_hw_probes -quiet -of_objects $pin_ila -filter {NAME =~ *sdo_level*}]] != 1} {
    error "Wrong image/probes: use this folder's program_ram.tcl."
}
reset_hw_ila -reset_compare_values true $pin_ila
set_property CONTROL.DATA_DEPTH 1024 $pin_ila
set_property CONTROL.TRIGGER_POSITION 0 $pin_ila
# This ILA was built without storage qualification: every clock is captured.
run_hw_ila -trigger_now $pin_ila
wait_on_hw_ila -timeout 5 $pin_ila
set pin_data [upload_hw_ila_data $pin_ila]
display_hw_ila_data $pin_data
file mkdir [file join $pin_root captures]
set pin_csv [file join $pin_root captures "pin_[clock format [clock seconds] -format %Y%m%d_%H%M%S].csv"]
write_hw_ila_data -force -csv_file $pin_csv $pin_data
set pin_f [open $pin_csv r]
set pin_lines [split [read $pin_f] \n]
close $pin_f
set pin_header [split [string trim [lindex $pin_lines 0]] ,]
set pin_column [lsearch -glob $pin_header *sdo_level*]
if {$pin_column < 0} {error "SDO CSV column not found; inspect the waveform. Saved $pin_csv"}
set pin_values {}
foreach pin_line [lrange $pin_lines 2 end] {
    set pin_fields [split [string trim $pin_line] ,]
    if {[llength $pin_fields] <= $pin_column} {continue}
    lappend pin_values [string trim [lindex $pin_fields $pin_column] {" }]
}
set pin_values [lsort -unique $pin_values]
if {$pin_values eq "0"} {
    puts "SDO_PIN_RESULT: LOW throughout capture (expected with 10k to GND)."
} elseif {$pin_values eq "1"} {
    puts "SDO_PIN_RESULT: HIGH throughout capture (expected with 10k to 3.3V)."
} else {
    puts "SDO_PIN_RESULT: mixed/unknown values {$pin_values}; check bias/contact and waveform."
}
puts "Saved $pin_csv; compare the result with a voltage measurement at J2_FPGA1 pin 8."
