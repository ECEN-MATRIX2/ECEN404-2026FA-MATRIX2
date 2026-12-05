`timescale 1ns/1ps
// ADS7042, 3.3-V AVDD/DVDD. One 100-MHz fabric clock; SCLK is an output,
// never an internal clock. See TI SBAS608C sections 8.6 and 10.3.4/10.4.1.
module adc_bench_reader #(
    parameter integer SAMPLE_DELAY_CYCLES = 6, // sample 60 ns after SCLK rises
    parameter integer SCLK_HALF_CYCLES = 10, // 5 MHz; allows input synchronizer margin
    parameter integer CS_HIGH_CYCLES = 4670, // 46.7 us gap + 3.3 us frame = 20 kSPS
    parameter integer STARTUP_CYCLES = 100000 // 1 ms board-settling allowance
)(
    input wire clk, reset,
    input wire adc_sdo,
    output reg adc_sclk = 0,
    output reg adc_cs_n = 1,
    output reg [11:0] adc_raw = 0,
    output reg data_valid = 0,
    output reg initialized = 0,
    output reg frame_error = 0,
    output wire adc_sdo_sync
);
    localparam STARTUP=0, HIGH_GAP=1, TRANSFER=2, FINISH=3;
    reg [1:0] state = STARTUP;
    integer timer = 0;
    integer falls = 0;
    reg calibrating = 1;
    reg bad_frame = 0;
    reg [11:0] shift_data = 0;
    (* ASYNC_REG = "TRUE" *) reg sdo_meta = 0, sdo_sync = 0;
    assign adc_sdo_sync = sdo_sync;
    always @(posedge clk) begin
        sdo_meta <= adc_sdo;
        sdo_sync <= sdo_meta;
    end
    always @(posedge clk) begin
        data_valid <= 0;
        frame_error <= 0;
        if (reset) begin
            state <= STARTUP; timer <= 0; falls <= 0;
            adc_sclk <= 0; adc_cs_n <= 1;
            adc_raw <= 0; initialized <= 0;
            calibrating <= 1; bad_frame <= 0; shift_data <= 0;
        end else case (state)
            STARTUP: begin
                if (timer == STARTUP_CYCLES-1) begin
                    timer <= CS_HIGH_CYCLES-1; state <= HIGH_GAP;
                end else timer <= timer+1;
            end
            HIGH_GAP: begin
                if (timer == 0) begin
                    adc_cs_n <= 0; adc_sclk <= 0;
                    falls <= 0; shift_data <= 0; bad_frame <= 0;
                    timer <= SCLK_HALF_CYCLES-1; state <= TRANSFER;
                end else timer <= timer-1;
            end
            TRANSFER: begin
                // Keep all 16 clocks and all four framing checks. Only move
                // the observation point into the high phase (60 ns after rise).
                // On the 2026-11-09 capture, synchronized SDO returned low
                // 30 ns after rise 15, so the old edge-time check rejected D0=1.
                // This adds settling margin without shifting the 12 data bits,
                // slowing SCLK, or changing the 50 us conversion interval.
                if (adc_sclk && timer == SCLK_HALF_CYCLES-SAMPLE_DELAY_CYCLES && !calibrating) begin
                    if (falls >= 2 && falls <= 13)
                        shift_data <= {shift_data[10:0], sdo_sync};
                    else if (sdo_sync != 1'b0) bad_frame <= 1;
                end
                if (timer == 0) begin
                    timer <= SCLK_HALF_CYCLES-1;
                    adc_sclk <= ~adc_sclk;
                    if (adc_sclk) begin
                        falls <= falls+1;
                        if ((calibrating && falls == 31) ||
                            (!calibrating && falls == 15)) state <= FINISH;
                    end
                end else timer <= timer-1;
            end
            FINISH: begin
                // Retain CS low for a half-period after the last falling edge.
                if (timer == 0) begin
                    adc_cs_n <= 1;
                    timer <= CS_HIGH_CYCLES-1; state <= HIGH_GAP;
                    if (calibrating) begin
                        // 32 clocks work for both power-up and FPGA-only reset.
                        calibrating <= 0; initialized <= 1;
                    end else if (bad_frame) frame_error <= 1;
                    else begin adc_raw <= shift_data; data_valid <= 1; end
                end else timer <= timer-1;
            end
            default: begin state <= STARTUP; timer <= 0; adc_cs_n <= 1;
                adc_sclk <= 0; calibrating <= 1; initialized <= 0; end
        endcase
    end
    // synthesis translate_off
    initial begin
        if (SCLK_HALF_CYCLES < 10 || SAMPLE_DELAY_CYCLES < 1 ||
            SAMPLE_DELAY_CYCLES >= SCLK_HALF_CYCLES || CS_HIGH_CYCLES < 20 || STARTUP_CYCLES < 1)
            $fatal(1, "Invalid ADS7042 timing for the 100-MHz implementation");
    end
    // synthesis translate_on
endmodule
