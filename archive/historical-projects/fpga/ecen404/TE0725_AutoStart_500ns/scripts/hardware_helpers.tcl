proc te_connect {} {
    open_hw_manager
    if {![llength [get_hw_servers -quiet]]} {connect_hw_server}
    set ts [get_hw_targets -quiet]
    if {[llength $ts]!=1} {error "Connect only the TE0725 XMOD JTAG target; found [llength $ts]."}
    set t [lindex $ts 0]; current_hw_target $t
    if {![get_property IS_OPENED $t]} {open_hw_target $t}
    set ds [get_hw_devices -quiet xc7a100t*]
    if {[llength $ds]!=1} {error "Expected one XC7A100T; check carrier power and XMOD."}
    set d [lindex $ds 0]; current_hw_device $d
    return $d
}
proc te_core {kind} {
    set ds [get_hw_devices -quiet xc7a100t*]
    if {[llength $ds]!=1} {error "Connect the TE0725 first."}
    if {$kind eq "vio"} {set cs [get_hw_vios -quiet -of_objects $ds -filter {CELL_NAME == u_vio}]}
    if {$kind eq "ila"} {set cs [get_hw_ilas -quiet -of_objects $ds -filter {CELL_NAME == u_ila}]}
    if {[llength $cs]!=1} {error "Expected one AutoStart $kind; use this package's matching BIT/LTX."}
    return [lindex $cs 0]
}
proc te_probe {core name} {
    set ps [get_hw_probes -quiet -of_objects $core -filter "NAME =~ *${name}*"]
    if {[llength $ps]!=1} {error "Cannot uniquely find $name: $ps"}
    return [lindex $ps 0]
}
proc te_read {v name} {
    set raw [get_property INPUT_VALUE [te_probe $v $name]]
    if {[scan $raw %x n]!=1} {error "Cannot parse $name=$raw"}
    return [expr {$n & 0xFFFFFFFF}]
}
proc te_write {v name value} {set_property OUTPUT_VALUE $value [te_probe $v $name]}
proc te_vio {} {
    set v [te_core vio]; refresh_hw_vio $v
    if {[te_read $v build_id]!=0xA0725002} {error "Wrong firmware: expected AutoStart build A0725002."}
    return $v
}
proc te_status {} {
    set v [te_vio]; set s [te_read $v status]; set a [te_read $v adc_raw]
    set f [te_read $v fault_reason]
    puts [format "ADC=%d (~%.3f V at carrier); EN=%d fault=%d polarity=%d polarity_ready=%d ADC_init=%d input_ready=%d auto_run=%d locked=%d" \
        $a [expr {$a*3.63/4096.0}] [expr {$s&1}] [expr {($s>>1)&1}] [expr {($s>>2)&1}] \
        [expr {($s>>3)&1}] [expr {($s>>4)&1}] [expr {($s>>5)&1}] [expr {($s>>6)&1}] [expr {($s>>7)&1}]]
    puts [format "Reason=0x%02X; frame errors=%d; frames=%d; gates=0x%02X" $f [te_read $v frame_errors] [te_read $v sample_index] [te_read $v gates]]
    set names {ADC_frame ADC_stale Input_range Input_frequency_or_missing_crossing Input_amplitude Clock_loss Controller_fault}
    for {set i 0} {$i<7} {incr i} {if {$f & (1<<$i)} {puts "FAULT: [lindex $names $i]"}}
    return $s
}
proc te_check_images {root} {
    source [file join $root scripts source_signature.tcl]
    te_check_stamp [file join $root images BUILD_OK.txt] [te_source_signature $root]
    set f [open [file join $root images IMAGE_CRC.tcldata] r]; set pairs [read $f]; close $f
    set required {te0725_top.bit te0725_top.ltx te0725_autostart.mcs}
    if {[llength $pairs]!=6 || [lsort [dict keys $pairs]] ne [lsort $required]} {
        error "Incomplete image checksum manifest; rebuild before programming."
    }
    foreach {name expected} $pairs {
        set f [open [file join $root images $name] rb]; set data [read $f]; close $f
        if {[zlib crc32 $data]!=$expected} {error "Image changed: $name; rebuild before programming."}
    }
}
