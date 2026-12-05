proc adc_get_ila {} {
    set ds [get_hw_devices -quiet xc7a100t*]
    if {[llength $ds] != 1} {error "Connect/program the TE0725 ADC test first."}
    set is [get_hw_ilas -quiet -of_objects [lindex $ds 0]]
    if {[llength $is] != 1} {error "Expected one ILA; program the ADC .bit with its matching .ltx."}
    return [lindex $is 0]
}
proc adc_probe {ila fragment} {
    set ps [get_hw_probes -quiet -of_objects $ila -filter "NAME =~ *${fragment}*"]
    if {[llength $ps] != 1} {
        error "Cannot uniquely find $fragment; available probes: [get_hw_probes -of_objects $ila]"
    }
    return [lindex $ps 0]
}
proc adc_show_capture {root ila mode} {
    wait_on_hw_ila -timeout 0.25 $ila
    set data [upload_hw_ila_data $ila]
    display_hw_ila_data $data
    file mkdir [file join $root captures]
    set stem [file join $root captures "${mode}_[clock format [clock seconds] -format %Y%m%d_%H%M%S]"]
    write_hw_ila_data -force ${stem}.ila $data
    write_hw_ila_data -force -csv_file ${stem}.csv $data
    puts "Capture saved: ${stem}.csv"
    return $data
}
