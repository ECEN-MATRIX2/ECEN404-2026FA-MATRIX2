`timescale 1ns / 1ps
// TE0725-04-72I-1-B, XC7A100T-2CSG324I.
// CLK_SYS: P17, 100 MHz. Green D2/SYSLED: M16, active HIGH.
// One complete blink every four seconds: 2 seconds OFF, 2 seconds ON.
// No PWM, ADC, or gate-enable outputs are instantiated.
module te0725_led_blink #(
    parameter integer HALF_PERIOD_CYCLES = 200_000_000
)(
    input  wire clk_100mhz,
    output reg  led = 1'b0
);
    localparam integer COUNT_WIDTH = (HALF_PERIOD_CYCLES > 1)
                                  ? $clog2(HALF_PERIOD_CYCLES) : 1;
    localparam [COUNT_WIDTH-1:0] LAST_COUNT = HALF_PERIOD_CYCLES - 1;
    // Vivado maps these initial values into the FPGA configuration.
    reg [COUNT_WIDTH-1:0] count = 0;

    always @(posedge clk_100mhz) begin
        if (count == LAST_COUNT) begin
            count <= 0;
            led <= ~led;
        end else begin
            count <= count + 1'b1;
        end
    end
endmodule
