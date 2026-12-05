# Decode one rejected frame from a continuous Vivado ILA CSV. If a trigger
# position is supplied, require the TRIGGER marker and error at that position.
proc te_summarize_failed_frame {path {trigger_pos {}} {sample_delay 0}} {
    set f [open $path r]
    try {
        gets $f header
        set names [lmap name [split $header ,] {string trim $name "\" \t"}]
        foreach field {adc_cs_n_OBUF adc_sclk_OBUF sdo_sync frame_error TRIGGER} {
            set col($field) [lsearch -exact $names $field]
            if {$col($field) < 0} {error "Missing $field column in $path"}
        }
        set window_col [lsearch -exact $names {Sample in Window}]
        if {$window_col < 0} {error "Missing Sample in Window column in $path"}
        set pending -1
        set bits ""
        set in_frame 0
        set complete_start 0
        set prev_cs ""
        set prev_clk ""
        set prev_sdo ""
        set last_index -1
        while {[gets $f line] >= 0} {
            set row [split $line ,]
            set index [string trim [lindex $row $window_col] "\" \t"]
            if {![string is integer -strict $index]} {continue}
            foreach field [array names col] {
                set v($field) [string trim [lindex $row $col($field)] "\" \t"]
            }
            if {$last_index >= 0 && $index != $last_index+1} {error "Noncontiguous capture at sample $index"}
            set last_index $index
            if {$v(adc_cs_n_OBUF) eq "0" && !$in_frame} {
                set bits ""
                set complete_start [expr {$prev_cs eq "1"}]
                set in_frame 1
            }
            if {$v(adc_cs_n_OBUF) eq "0" && $prev_clk eq "0" && $v(adc_sclk_OBUF) eq "1"} {
                # ILA and reader share clk. The reader sees SDO on the tick
                # that schedules SCLK high; ILA shows SCLK high one row later.
                set pending [expr {$index+$sample_delay}]
            }
            if {$index == $pending} {append bits $prev_sdo; set pending -1}
            if {$v(frame_error) eq "1" && ($trigger_pos eq "" || ($index == $trigger_pos && $v(TRIGGER) eq "1"))} {
                if {!$complete_start || !$in_frame || $v(adc_cs_n_OBUF) ne "1" || $prev_cs ne "0" || ![regexp {^[01]{16}$} $bits]} {
                    error "Rejected sample $index lacks a complete 16-clock frame. Use a continuous capture."
                }
                set bad {}
                foreach edge {1 2 15 16} {
                    if {[string index $bits [expr {$edge-1}]] eq "1"} {lappend bad $edge}
                }
                puts "Frame at sample $index: SDO bits sampled ${sample_delay} fabric cycles after each SCLK rising edge = $bits"
                if {[llength $bad]} {
                    puts "Expected zero but saw one at SCLK rising edge(s): [join $bad {, }]"
                } else {
                    puts "All four sampled framing bits are zero despite frame_error. Check capture alignment and the loaded reader."
                }
                return $bits
            }
            if {$v(adc_cs_n_OBUF) eq "1"} {set in_frame 0}
            set prev_cs $v(adc_cs_n_OBUF)
            set prev_clk $v(adc_sclk_OBUF)
            set prev_sdo $v(sdo_sync)
        }
        error "No matching frame_error pulse found in $path"
    } finally {close $f}
}
