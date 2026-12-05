# CRC32 change detection, not a security/authenticity mechanism.
proc te_source_signature {root} {
    set result {}
    foreach folder {rtl sim constraints scripts} {
        foreach f [lsort [glob -nocomplain [file join $root $folder *]]] {
            if {![file isfile $f]} {continue}
            set fd [open $f rb]; set bytes [read $fd]; close $fd
            lappend result [list $folder/[file tail $f] [zlib crc32 $bytes]]
        }
    }
    return [zlib crc32 $result]
}
proc te_write_stamp {path value} {set f [open $path w]; puts $f $value; close $f}
proc te_check_stamp {path value} {
    if {![file exists $path]} {error "Required validation stamp missing: $path"}
    set f [open $path r]; set got [string trim [read $f]]; close $f
    if {$got ne $value} {error "Sources changed since validation; rerun simulation and build."}
}
