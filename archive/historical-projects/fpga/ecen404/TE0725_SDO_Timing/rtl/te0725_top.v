`timescale 1ns/1ps
// Synthesis top for TE0725-04-72I-1-B on the Capstone carrier.
// RUN/RESET are controlled through the included JTAG VIO; RUN defaults LOW.
module te0725_top (
    input wire clk_100mhz, adc_sdo,
    output wire adc_sclk, adc_cs_n, led, gate_en,
    output wire [7:0] gates
);
    wire clk, locked;
    te0725_clock clocks(.clk_100mhz(clk_100mhz), .clk(clk), .locked(locked));
    (* MARK_DEBUG="TRUE" *) wire run_command, reset_command;
    (* MARK_DEBUG="TRUE" *) wire [11:0] adc_raw;
    (* MARK_DEBUG="TRUE" *) wire sample_strobe, data_valid, frame_error, initialized;
    (* MARK_DEBUG="TRUE" *) wire sdo_sync, pwm_a, pwm_b;
    (* MARK_DEBUG="TRUE" *) wire [31:0] frame_errors, sample_index, time_us;
    (* MARK_DEBUG="TRUE" *) wire [7:0] status;
    wire fault_latched, vg_pol, polarity_ready, off_seen, run_filtered;
    wire left_busy, right_busy, reset_active;
    assign status={locked,run_filtered,off_seen,initialized,polarity_ready,vg_pol,fault_latched,gate_en};
    te0725_control_core u_core (
        .clk(clk), .clock_ok(locked), .reset_request(reset_command),
        .run_request(run_command), .adc_sdo(adc_sdo), .adc_sclk(adc_sclk), .adc_cs_n(adc_cs_n),
        .gates(gates), .gate_en(gate_en), .led(led), .adc_raw(adc_raw),
        .data_valid(data_valid), .frame_error(frame_error), .initialized(initialized),
        .sample_strobe(sample_strobe), .sdo_sync(sdo_sync), .fault_latched(fault_latched),
        .vg_pol(vg_pol), .polarity_ready(polarity_ready), .off_seen(off_seen), .run_filtered(run_filtered),
        .pwm_a(pwm_a), .pwm_b(pwm_b), .left_busy(left_busy), .right_busy(right_busy),
        .sample_index(sample_index), .frame_errors(frame_errors), .time_us(time_us),
        .reset_active(reset_active));
    te0725_control_vio u_vio (
        .clk(clk), .probe_out0(run_command), .probe_out1(reset_command),
        .probe_in0(adc_raw), .probe_in1(status), .probe_in2(gates),
        .probe_in3(frame_errors), .probe_in4(sample_index), .probe_in5(time_us));
    te0725_control_ila u_ila (
        .clk(clk), .probe0(adc_raw), .probe1(sample_strobe), .probe2(data_valid),
        .probe3(frame_error), .probe4(status), .probe5(gates), .probe6(pwm_a), .probe7(pwm_b),
        .probe8(adc_cs_n), .probe9(adc_sclk), .probe10(sdo_sync), .probe11(frame_errors),
        .probe12(sample_index), .probe13(run_command), .probe14(reset_command), .probe15(time_us));
endmodule
