set_param project.enableReportConfiguration 0
load_feature core
current_fileset
xsim {arty_sim} -autoloadwcfg -tclbatch {../scripts/standalone_waves.tcl}
