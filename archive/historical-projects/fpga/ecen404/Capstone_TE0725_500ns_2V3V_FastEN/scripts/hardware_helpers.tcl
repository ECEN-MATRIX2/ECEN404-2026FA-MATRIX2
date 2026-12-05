proc te_get_core {kind} {
    set ds [get_hw_devices -quiet xc7a100t*]
    if {[llength $ds]!=1} {error "Connect/program the TE0725 FastEN design first."}
    if {$kind eq "vio"} {set cs [get_hw_vios -quiet -of_objects $ds -filter {CELL_NAME == u_vio}]}
    if {$kind eq "ila"} {set cs [get_hw_ilas -quiet -of_objects $ds -filter {CELL_NAME == u_ila}]}
    if {[llength $cs]!=1} {error "Expected one FastEN $kind; use this package's matching .bit/.ltx."}
    return [lindex $cs 0]
}
proc te_probe {core fragment} {
    set ps [get_hw_probes -quiet -of_objects $core -filter "NAME =~ *${fragment}*"]
    if {[llength $ps]!=1} {error "Cannot uniquely find $fragment; probes: [get_hw_probes -of_objects $core]"}
    return [lindex $ps 0]
}
proc te_write_control {vio name value} {
    set_property OUTPUT_VALUE $value [te_probe $vio $name]
}
proc te_read_value {vio name} {
    set raw [get_property INPUT_VALUE [te_probe $vio $name]]
    # Vivado VIO INPUT_VALUE is a hexadecimal string, independent of GUI radix.
    if {[scan $raw %x value]!=1} {error "Cannot parse VIO $name value: $raw"}
    return $value
}
proc te_status {} {
    set v [te_get_core vio]
    refresh_hw_vio $v
    set s [te_read_value $v status]
    set a [te_read_value $v adc_raw]
    puts [format "ADC=%d (~%.3f V at carrier); EN=%d fault=%d polarity=%d ready=%d ADC_init=%d OFF_seen=%d run_filtered=%d locked=%d" \
        $a [expr {$a*3.63/4096.0}] [expr {$s&1}] [expr {($s>>1)&1}] [expr {($s>>2)&1}] \
        [expr {($s>>3)&1}] [expr {($s>>4)&1}] [expr {($s>>5)&1}] [expr {($s>>6)&1}] [expr {($s>>7)&1}]]
    puts "Frame errors: [te_read_value $v frame_errors]; frames: [te_read_value $v sample_index]"
    return $s
}
proc te_capture_display {root ila mode} {
    wait_on_hw_ila -timeout 5 $ila
    set data [upload_hw_ila_data $ila]
    file mkdir [file join $root captures]
    set stem [file join $root captures "${mode}_[clock format [clock seconds] -format %Y%m%d_%H%M%S]"]
    write_hw_ila_data -force ${stem}.ila $data
    write_hw_ila_data -force -csv_file ${stem}.csv $data
    puts "Capture saved: ${stem}.csv"
    # Never use display_hw_ila_data -reset (crashed this user's Vivado).
    display_hw_ila_data $data
    return $data
}
