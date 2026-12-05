`timescale 1ns/1ps
// Behavioral protocol model based on TI SBAS608C, independent of reader FSM.
// Includes worst-case 30-ns data output delay for AVDD >= 1.8 V.
// This is a digital model: no analog noise, RC phase lag, or power-stage physics.
module ads7042_model #(parameter integer TRAILING_ZERO_DELAY_NS = 30) (
    input wire power_reset, cs_n, sclk,
    input wire [11:0] analog_code,
    input wire [1:0] inject_error, // 0=normal, 1=stuck high, 2=stuck low
    output wire sdo,
    output reg [11:0] sampled_code = 0,
    output reg calibrated = 0,
    output reg calibration_frame = 0
);
    reg serial_bit = 0;
    integer falling_edges = 0;
    realtime last_cs_rise = -100000;
    realtime last_cs_fall = 0;
    realtime last_clk_edge = 0;
    realtime last_fall = 0;
    assign sdo = cs_n ? 1'bz : inject_error == 1 ? 1'b1 :
                 inject_error == 2 ? 1'b0 : serial_bit;
    always @(posedge power_reset) begin
        calibrated = 0; calibration_frame = 0; falling_edges = 0;
    end
    always @(negedge cs_n) begin
        if (!power_reset) begin
            if ($realtime-last_cs_rise < 200) $fatal(1, "ADC acquisition gap too short");
            last_cs_fall = $realtime;
            last_clk_edge = $realtime;
            falling_edges = 0;
            calibration_frame = !calibrated;
            sampled_code = analog_code;
            serial_bit <= #10 0;
        end
    end
    always @(negedge sclk) if (!cs_n && !power_reset) begin
        if (falling_edges == 0 && $realtime-last_cs_fall < 15)
            $fatal(1, "ADC CS setup violation");
        if ($realtime-last_clk_edge < 28) $fatal(1, "ADC high pulse too short");
        last_clk_edge = $realtime;
        last_fall = $realtime;
        falling_edges = falling_edges+1;
        if (!calibration_frame && falling_edges == 14)
            serial_bit <= #(TRAILING_ZERO_DELAY_NS) 0;
        else if (calibration_frame || falling_edges == 1 || falling_edges > 14)
            serial_bit <= #30 0;
        else serial_bit <= #30 sampled_code[13-falling_edges];
    end
    always @(posedge sclk) if (!cs_n && !power_reset) begin
        if ($realtime-last_clk_edge < 28) $fatal(1, "ADC low pulse too short");
        last_clk_edge = $realtime;
    end
    always @(posedge cs_n) if (!power_reset && $realtime > 0) begin
        if ($realtime-last_fall < 10) $fatal(1, "ADC CS hold violation");
        if (calibration_frame && falling_edges < 16) $fatal(1, "Incomplete power-up calibration");
        if (!calibration_frame && falling_edges < 14) $fatal(1, "Incomplete ADC conversion");
        if (falling_edges >= 32 || (calibration_frame && falling_edges >= 16)) calibrated = 1;
        last_cs_rise = $realtime;
    end
endmodule
