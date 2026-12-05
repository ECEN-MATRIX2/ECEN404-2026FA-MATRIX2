`timescale 1ns/1ps
// Header-only input diagnostic, not ADC measurement firmware.
// ADS7042 SDO is high-impedance while CS_N is HIGH.
module te0725_sdo_pin_test (
    input wire clk_100mhz,
    input wire adc_sdo,
    output wire adc_cs_n, adc_sclk, led, gate_en,
    output wire [7:0] gates
);
    assign adc_cs_n = 1'b1;
    assign adc_sclk = 1'b0;
    assign gate_en = 1'b0;
    assign gates = 8'h00;
    (* ASYNC_REG = "TRUE" *) reg sdo_meta = 0;
    (* ASYNC_REG = "TRUE", MARK_DEBUG = "TRUE" *) reg sdo_level = 0;
    (* MARK_DEBUG = "TRUE" *) reg [31:0] test_ticks = 0;
    always @(posedge clk_100mhz) begin
        sdo_meta <= adc_sdo;
        sdo_level <= sdo_meta;
        test_ticks <= test_ticks + 1'b1;
    end
    // D2 on TE0725-04-72I-1-B has its cathode at GND: HIGH lights it.
    assign led = sdo_level;
    sdo_pin_ila u_pin_ila (
        .clk(clk_100mhz), .probe0(sdo_level), .probe1(test_ticks)
    );
endmodule
