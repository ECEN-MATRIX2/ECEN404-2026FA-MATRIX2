`timescale 1ns/1ps
// TE0725 oscillator is 100 MHz. Retain LOCKED for clock-loss/reset gating.
module te0725_clock(input wire clk_100mhz, output wire clk, locked);
    wire clkin, feedback, feedback_buf, clkout;
    IBUF input_buffer (.I(clk_100mhz), .O(clkin));
    BUFG feedback_buffer (.I(feedback), .O(feedback_buf));
    BUFG clock_buffer (.I(clkout), .O(clk));
    MMCME2_BASE #(.CLKIN1_PERIOD(10.0), .CLKFBOUT_MULT_F(10.0),
        .DIVCLK_DIVIDE(1), .CLKOUT0_DIVIDE_F(10.0), .STARTUP_WAIT("FALSE")) mmcm (
        .CLKIN1(clkin), .CLKFBIN(feedback_buf), .CLKFBOUT(feedback),
        .CLKOUT0(clkout), .LOCKED(locked), .PWRDWN(1'b0), .RST(1'b0),
        .CLKFBOUTB(), .CLKOUT0B(), .CLKOUT1(), .CLKOUT1B(),
        .CLKOUT2(), .CLKOUT2B(), .CLKOUT3(), .CLKOUT3B(),
        .CLKOUT4(), .CLKOUT5(), .CLKOUT6());
endmodule
