`timescale 1ns/1ps
module te0725_auto_core #(
    parameter integer ADC_STARTUP_CYCLES=10000000, // 100 ms settling at cold boot/reset
    parameter integer HALF_MIN=769000, HALF_MAX=910000, GOOD_HALVES=8,
    parameter integer ADC_TIMEOUT=25000
)(
    input wire clk, clock_ok, reset_request, stop_command, adc_sdo,
    output wire adc_sclk, adc_cs_n, gate_en, led,
    output wire [7:0] gates, fault_reason,
    output wire [11:0] adc_raw,
    output wire data_valid, frame_error, initialized, sample_strobe, sdo_sync,
    output wire fault_latched, vg_pol, polarity_ready, input_ready, run_filtered,
    output wire pwm_a, pwm_b, left_busy, right_busy, reset_active,
    output wire [3:0] good_halves,
    output reg [31:0] sample_index=0, frame_errors=0, time_us=0
);
    wire async_reset=reset_request || !clock_ok;
    (* ASYNC_REG="TRUE" *) reg [3:0] reset_pipe=4'hf;
    always @(posedge clk or posedge async_reset)
        if(async_reset) reset_pipe<=4'hf;
        else reset_pipe<={reset_pipe[2:0],1'b0};
    wire reset=reset_pipe[3];
    assign reset_active=reset || async_reset;
    // A clock-loss fault survives recovery of the MMCM; no autonomous retry.
    reg ever_locked=0;
    always @(posedge clk) if(clock_ok) ever_locked<=1;
    wire loss_event=ever_locked && !clock_ok;
    reg clock_fault=0;
    always @(posedge clk or posedge loss_event)
        if(loss_event) clock_fault<=1;
        else if(reset_request) clock_fault<=0;
    (* ASYNC_REG="TRUE" *) reg stop_meta=0, stop_sync=0;
    always @(posedge clk) begin
        if(reset) begin stop_meta<=stop_command; stop_sync<=stop_command; end
        else begin stop_meta<=stop_command; stop_sync<=stop_meta; end
    end
    adc_bench_reader #(.STARTUP_CYCLES(ADC_STARTUP_CYCLES)) sensing (
        .clk(clk),.reset(reset),.adc_sdo(adc_sdo),.adc_sclk(adc_sclk),.adc_cs_n(adc_cs_n),
        .adc_raw(adc_raw),.data_valid(data_valid),.initialized(initialized),
        .frame_error(frame_error),.adc_sdo_sync(sdo_sync));
    wire [7:0] guard_reason;
    input_guard #(.HALF_MIN(HALF_MIN),.HALF_MAX(HALF_MAX),.GOOD_HALVES(GOOD_HALVES),
        .ADC_TIMEOUT(ADC_TIMEOUT)) guard (
        .clk(clk),.reset(reset),.initialized(initialized),.data_valid(data_valid),
        .frame_error(frame_error),.adc_raw(adc_raw),.ready(input_ready),
        .reason(guard_reason),.good_halves(good_halves));
    wire ctrl_fault, core_en;
    wire [7:0] core_gates;
    assign fault_reason=guard_reason | (clock_fault ? 8'h20 : 0) | (ctrl_fault ? 8'h40 : 0);
    assign fault_latched=|fault_reason;
    assign run_filtered=input_ready && !stop_sync && !fault_latched;
    // Hold the established commutator OFF during input qualification.
    // Once running, preserve its rail, frame, and stale-sample protections.
    dab_mc_controller #(.ADC_TIMEOUT_CYCLES(ADC_TIMEOUT)) ctrl (
        .clk(clk),.reset(reset),.run_request(run_filtered),.adc_raw(adc_raw),
        .data_valid(data_valid && input_ready),.adc_initialized(initialized && input_ready),
        .adc_frame_error(frame_error && input_ready),.gates(core_gates),.gate_en(core_en),
        .fault_latched(ctrl_fault),.vg_pol(vg_pol),.polarity_ready(polarity_ready),
        .pwm_a(pwm_a),.pwm_b(pwm_b),.left_busy(left_busy),.right_busy(right_busy));
    assign gates=(reset_active || fault_latched) ? 8'h00 : core_gates;
    assign gate_en=core_en && !reset_active && !fault_latched;
    assign sample_strobe=data_valid || frame_error;
    reg [6:0] us_div=0;
    reg [26:0] led_count=0;
    always @(posedge clk) begin
        if(reset) begin
            sample_index<=0; frame_errors<=0; time_us<=0; us_div<=0; led_count<=0;
        end else begin
            if(sample_strobe) sample_index<=sample_index+1;
            if(frame_error) frame_errors<=frame_errors+1;
            if(us_div==99) begin us_div<=0; time_us<=time_us+1; end
            else us_div<=us_div+1;
            if(led_count==99999999) led_count<=0; else led_count<=led_count+1;
        end
    end
    // D2 green: solid RUN, 1 Hz waiting/inhibited, off fault/reset.
    assign led=!reset_active && !fault_latched && (gate_en || led_count<50000000);
endmodule
