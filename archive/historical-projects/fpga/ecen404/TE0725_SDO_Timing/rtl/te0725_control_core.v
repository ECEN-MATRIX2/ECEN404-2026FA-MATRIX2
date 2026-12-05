`timescale 1ns/1ps
// Carrier: 1k series / 10k shunt, unity buffer, ADS7042 AVDD nominal 3.3 V.
// Connector 2..3 V -> ADC 1.818..2.727 V -> codes about 2257..3385.
// Connector midpoint 2.5 V -> ADC code round(4096*2.5/3.63)=2821.
module te0725_control_core #(
    parameter integer ADC_ZERO_CODE=2821,
    parameter integer DEBOUNCE_CYCLES=1000000,
    parameter integer ADC_STARTUP_CYCLES=100000,
    parameter integer ADC_TIMEOUT_CYCLES=25000
)(
    input wire clk, clock_ok, reset_request, run_request, adc_sdo,
    output wire adc_sclk, adc_cs_n,
    output wire [7:0] gates,
    output wire gate_en, led,
    output wire [11:0] adc_raw,
    output wire data_valid, frame_error, initialized, sample_strobe, sdo_sync,
    output wire fault_latched, vg_pol, polarity_ready, off_seen, run_filtered,
    output wire pwm_a, pwm_b, left_busy, right_busy,
    output reg [31:0] sample_index=0, frame_errors=0, time_us=0,
    output wire reset_active
);
    wire async_reset=reset_request || !clock_ok;
    (* ASYNC_REG="TRUE" *) reg [3:0] reset_pipe=4'hf;
    always @(posedge clk or posedge async_reset)
        if(async_reset) reset_pipe<=4'hf;
        else reset_pipe<={reset_pipe[2:0],1'b0};
    wire reset=reset_pipe[3];
    assign reset_active=reset || async_reset;
    (* ASYNC_REG="TRUE" *) reg run_meta=0, run_sync=0;
    always @(posedge clk) begin
        if(reset) begin run_meta<=0; run_sync<=0; end
        else begin run_meta<=run_request; run_sync<=run_meta; end
    end
    reg filtered=0, armed=0, previous_run=0;
    integer debounce_count=0;
    assign run_filtered=filtered;
    assign off_seen=armed;
    always @(posedge clk) begin
        if(reset) begin
            filtered<=0; armed<=0; debounce_count<=0; previous_run<=0;
        end else begin
            previous_run<=run_sync;
            if(run_sync!=previous_run) debounce_count<=0;
            else if(debounce_count<DEBOUNCE_CYCLES) debounce_count<=debounce_count+1;
            if(!run_sync) filtered<=0;
            if(debounce_count==DEBOUNCE_CYCLES && run_sync==previous_run) begin
                if(!run_sync) armed<=1;
                else if(armed) filtered<=1;
            end
        end
    end
    // Preserve the reader used for the carrier's successful DC measurements:
    // 5 MHz SCLK, 32-clock initialization, then 16-clock frames at 20 kSPS.
    adc_bench_reader #(.STARTUP_CYCLES(ADC_STARTUP_CYCLES)) sensing (
        .clk(clk), .reset(reset), .adc_sdo(adc_sdo),
        .adc_sclk(adc_sclk), .adc_cs_n(adc_cs_n), .adc_raw(adc_raw),
        .data_valid(data_valid), .initialized(initialized), .frame_error(frame_error),
        .adc_sdo_sync(sdo_sync));
    wire [7:0] core_gates;
    wire core_en;
    dab_mc_controller #(.ADC_ZERO_CODE(ADC_ZERO_CODE),
        .ADC_TIMEOUT_CYCLES(ADC_TIMEOUT_CYCLES)) ctrl (
        .clk(clk), .reset(reset), .run_request(filtered),
        .adc_raw(adc_raw), .data_valid(data_valid), .adc_initialized(initialized),
        .adc_frame_error(frame_error), .gates(core_gates), .gate_en(core_en),
        .fault_latched(fault_latched), .vg_pol(vg_pol), .polarity_ready(polarity_ready),
        .pwm_a(pwm_a), .pwm_b(pwm_b), .left_busy(left_busy), .right_busy(right_busy));
    assign gates=reset_active ? 8'h00 : core_gates;
    // FastEN follows synchronized RUN after stable OFF, before ON debounce.
    // Retain EN through controlled PARK; reset/clock loss/fault override it.
    assign gate_en=((run_sync && armed) || core_en) && !reset_active && !fault_latched;
    assign sample_strobe=data_valid || frame_error;
    reg [6:0] us_div=0;
    integer led_count=0;
    reg led_phase=0;
    always @(posedge clk) begin
        if(reset) begin
            sample_index<=0; frame_errors<=0; time_us<=0; us_div<=0;
            led_count<=0; led_phase<=0;
        end else begin
            if(sample_strobe) sample_index<=sample_index+1;
            if(frame_error) frame_errors<=frame_errors+1;
            if(us_div==99) begin us_div<=0; time_us<=time_us+1; end
            else us_div<=us_div+1;
            if(led_count >= (gate_en ? 10000000 : 100000000)-1) begin
                led_count<=0; led_phase<=!led_phase;
            end else led_count<=led_count+1;
        end
    end
    assign led=!reset_active && (fault_latched || led_phase);
endmodule
