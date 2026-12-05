`timescale 1ns/1ps
module te0725_adc_test (
    input wire clk_100mhz, adc_sdo,
    output wire adc_sclk, adc_cs_n, led, gate_en,
    output wire [7:0] gates
);
    // Distinct top-level net names are retained in the generated .ltx file.
    (* MARK_DEBUG = "TRUE" *) wire [11:0] adc_raw;
    (* MARK_DEBUG = "TRUE" *) wire sample_strobe, data_valid, frame_error, initialized;
    (* MARK_DEBUG = "TRUE" *) wire [31:0] sample_index, frame_errors, time_us;
    (* MARK_DEBUG = "TRUE" *) wire sdo_sync;
    adc_test_core u_core (
        .clk(clk_100mhz), .reset(1'b0), .adc_sdo(adc_sdo),
        .adc_sclk(adc_sclk), .adc_cs_n(adc_cs_n), .adc_raw(adc_raw),
        .sample_strobe(sample_strobe), .data_valid(data_valid),
        .frame_error(frame_error), .initialized(initialized), .sdo_sync(sdo_sync),
        .sample_index(sample_index), .frame_errors(frame_errors), .time_us(time_us),
        .led(led), .gates(gates), .gate_en(gate_en)
    );
    adc_test_ila u_ila (
        .clk(clk_100mhz), .probe0(adc_raw), .probe1(sample_strobe),
        .probe2(data_valid), .probe3(frame_error), .probe4(initialized),
        .probe5(sample_index), .probe6(frame_errors), .probe7(time_us),
        .probe8(adc_cs_n), .probe9(adc_sclk), .probe10(sdo_sync)
    );
endmodule
