`timescale 1ns/1ps
module te0725_top (
    input wire clk_100mhz, adc_sdo,
    output wire adc_sclk, adc_cs_n, led, gate_en,
    output wire [7:0] gates
);
    wire clk, locked;
    te0725_clock clocks(.clk_100mhz(clk_100mhz),.clk(clk),.locked(locked));
    (* MARK_DEBUG="TRUE" *) wire stop_command, reset_command;
    (* MARK_DEBUG="TRUE" *) wire [11:0] adc_raw;
    (* MARK_DEBUG="TRUE" *) wire data_valid,frame_error,initialized,sample_strobe,sdo_sync;
    (* MARK_DEBUG="TRUE" *) wire pwm_a,pwm_b,input_ready;
    (* MARK_DEBUG="TRUE" *) wire [31:0] frame_errors,sample_index,time_us;
    (* MARK_DEBUG="TRUE" *) wire [7:0] status,fault_reason;
    wire fault_latched,vg_pol,polarity_ready,run_filtered,left_busy,right_busy,reset_active;
    wire [3:0] good_halves;
    assign status={locked,run_filtered,input_ready,initialized,polarity_ready,vg_pol,fault_latched,gate_en};
    te0725_auto_core u_core (
        .clk(clk),.clock_ok(locked),.reset_request(reset_command),.stop_command(stop_command),
        .adc_sdo(adc_sdo),.adc_sclk(adc_sclk),.adc_cs_n(adc_cs_n),.gates(gates),.gate_en(gate_en),
        .led(led),.adc_raw(adc_raw),.data_valid(data_valid),.frame_error(frame_error),
        .initialized(initialized),.sample_strobe(sample_strobe),.sdo_sync(sdo_sync),
        .fault_latched(fault_latched),.fault_reason(fault_reason),.vg_pol(vg_pol),
        .polarity_ready(polarity_ready),.input_ready(input_ready),.run_filtered(run_filtered),
        .pwm_a(pwm_a),.pwm_b(pwm_b),.left_busy(left_busy),.right_busy(right_busy),
        .sample_index(sample_index),.frame_errors(frame_errors),.time_us(time_us),
        .reset_active(reset_active),.good_halves(good_halves));
    // TE0725 REV04 red D3 is active-low on DONE. Leave startup in control
    // until EOS, then drive DONE high normally and low for a latched fault.
    // GSR/GTS/CCLK are NOT commandeered. DONE low also appears in HW Manager.
    wire eos;
    STARTUPE2 #(.PROG_USR("FALSE"),.SIM_CCLK_FREQ(0.0)) status_led (
        .CFGCLK(),.CFGMCLK(),.EOS(eos),.PREQ(),.CLK(1'b0),.GSR(1'b0),.GTS(1'b0),
        .KEYCLEARB(1'b1),.PACK(1'b0),.USRCCLKO(1'b0),.USRCCLKTS(1'b1),
        .USRDONEO(!fault_latched),.USRDONETS(!eos));
    (* MARK_DEBUG="TRUE", KEEP="TRUE" *) wire [31:0] build_id=32'hA0725002;
    te0725_auto_vio u_vio (
        .clk(clk),.probe_out0(stop_command),.probe_out1(reset_command),
        .probe_in0(adc_raw),.probe_in1(status),.probe_in2(gates),
        .probe_in3(frame_errors),.probe_in4(sample_index),.probe_in5(time_us),
        .probe_in6(fault_reason),.probe_in7(build_id));
    te0725_auto_ila u_ila (
        .clk(clk),.probe0(adc_raw),.probe1(sample_strobe),.probe2(data_valid),
        .probe3(frame_error),.probe4(status),.probe5(gates),.probe6(pwm_a),.probe7(pwm_b),
        .probe8(adc_cs_n),.probe9(adc_sclk),.probe10(sdo_sync),.probe11(frame_errors),
        .probe12(sample_index),.probe13(stop_command),.probe14(reset_command),.probe15(time_us),
        .probe16(fault_reason),.probe17(good_halves));
endmodule
