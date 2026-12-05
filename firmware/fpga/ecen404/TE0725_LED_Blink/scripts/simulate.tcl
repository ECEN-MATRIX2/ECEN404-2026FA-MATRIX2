set te_root [file normalize [file join [file dirname [info script]] ..]]
source [file join $te_root scripts create_project.tcl]
catch {close_sim}
launch_simulation -simset sim_1 -mode behavioral
add_wave -r /te0725_led_blink_tb/*
run all
puts "Look for PASS in the simulation output; the testbench accelerates the blink."
