set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts hardware_helpers.tcl]

# Overwrites the startup image after all local validation gates pass.
te_check_images $te_root
set d [te_connect]
set part s25fl256sxxxxxx0-spi-x1_x2_x4
set parts [get_cfgmem_parts -quiet -of_objects $d $part]
if {![llength $parts]} {error "S25FL256S flash definition unavailable; nothing programmed."}
set cfg [get_property PROGRAM.HW_CFGMEM $d]
if {$cfg eq ""} {
    create_hw_cfgmem -hw_device $d [lindex $parts 0]
    set cfg [get_property PROGRAM.HW_CFGMEM $d]
}
if {![string equal -nocase [get_property CFGMEM_PART $cfg] $part]} {
    error "Wrong configuration-memory part selected; expected $part."
}
# If this AutoStart image is running, park it before replacing it with the helper.
set vs [get_hw_vios -quiet -of_objects $d -filter {CELL_NAME == u_vio}]
if {[llength $vs]==1} {
    set ps [get_hw_probes -quiet -of_objects $vs -filter {NAME =~ *stop_command*}]
    if {[llength $ps]==1} {set_property OUTPUT_VALUE 1 $ps; commit_hw_vio $vs; after 15}
}
set_property PROGRAM.ADDRESS_RANGE use_file $cfg
set_property PROGRAM.FILES [list [file join $te_root images te0725_autostart.mcs]] $cfg
set_property PROGRAM.PRM_FILE {} $cfg
set_property PROGRAM.UNUSED_PIN_TERMINATION pull-none $cfg
set_property PROGRAM.ERASE 1 $cfg
set_property PROGRAM.BLANK_CHECK 1 $cfg
set_property PROGRAM.CFG_PROGRAM 1 $cfg
set_property PROGRAM.VERIFY 1 $cfg
if {[lsearch -exact [list_property $cfg] PROGRAM.CHECKSUM]>=0} {set_property PROGRAM.CHECKSUM 0 $cfg}
set_property PROBES.FILE {} $d
set_property FULL_PROBES.FILE {} $d
set helper [get_property PROGRAM.HW_CFGMEM_BITFILE $d]
if {$helper eq ""} {error "Vivado did not provide a flash helper."}
puts "Programming startup flash: keep carrier power and XMOD connected; matrix power stage must be disconnected."
create_hw_bitstream -hw_device $d $helper
program_hw_devices $d
program_hw_cfgmem $cfg
puts "TE0725_AUTOSTART_FLASH_VERIFIED"
puts "Flash helper remains in RAM. Power off carrier and XMOD USB before removing XMOD; then cold-boot from carrier power."
puts "The new image starts PWM/EN automatically when the ADC and sense input qualify."
