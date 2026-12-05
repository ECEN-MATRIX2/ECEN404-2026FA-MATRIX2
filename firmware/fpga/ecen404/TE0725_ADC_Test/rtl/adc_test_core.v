`timescale 1ns/1ps
// Dedicated measurement firmware. No modulation or gate sequencing is present.
module adc_test_core #(
    parameter integer STARTUP_CYCLES = 100000,
    parameter integer LED_HALF_CYCLES = 200000000
)(
    input wire clk, reset, adc_sdo,
    output wire adc_sclk, adc_cs_n,
    output wire [11:0] adc_raw,
    output wire data_valid, frame_error, initialized, sdo_sync,
    output wire sample_strobe,
    output reg [31:0] sample_index = 0,
    output reg [31:0] frame_errors = 0,
    output reg [31:0] time_us = 0,
    output reg led = 0,
    output wire [7:0] gates,
    output wire gate_en
);
    assign gates = 8'h00;
    assign gate_en = 1'b0;
    // Capture failed frames too: a disconnected/stuck-high SDO must not cause
    // the slow ILA capture to wait forever for a valid sample.
    assign sample_strobe = data_valid | frame_error;
    reg [6:0] us_div = 0;
    reg [27:0] led_div = 0;
    adc_bench_reader #(.STARTUP_CYCLES(STARTUP_CYCLES)) u_reader (
        .clk(clk), .reset(reset), .adc_sdo(adc_sdo),
        .adc_sclk(adc_sclk), .adc_cs_n(adc_cs_n), .adc_raw(adc_raw),
        .data_valid(data_valid), .initialized(initialized),
        .frame_error(frame_error), .adc_sdo_sync(sdo_sync)
    );
    always @(posedge clk) begin
        if (reset) begin
            sample_index <= 0; frame_errors <= 0; time_us <= 0;
            us_div <= 0; led_div <= 0; led <= 0;
        end else begin
            if (sample_strobe) sample_index <= sample_index + 1'b1;
            if (frame_error) frame_errors <= frame_errors + 1'b1;
            if (us_div == 99) begin us_div <= 0; time_us <= time_us + 1'b1; end
            else us_div <= us_div + 1'b1;
            if (led_div == LED_HALF_CYCLES-1) begin
                led_div <= 0; led <= ~led;
            end else led_div <= led_div + 1'b1;
        end
    end
endmodule
