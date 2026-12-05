`timescale 1ns/1ps
module adc_test_tb;
    reg clk = 0, reset = 1, power_reset = 1;
    reg [11:0] analog_code = 0;
    reg [1:0] inject_error = 0;
    wire adc_sdo, adc_cs_n, adc_sclk, led, gate_en;
    wire [7:0] gates;
    wire [11:0] adc_raw, sampled_code;
    wire data_valid, frame_error, initialized, sample_strobe, sdo_sync;
    wire calibrated, calibration_frame;
    wire [31:0] sample_index, frame_errors, time_us;
    always #5 clk = ~clk;
    adc_test_core #(.STARTUP_CYCLES(100), .LED_HALF_CYCLES(25)) dut (
        .clk(clk), .reset(reset), .adc_sdo(adc_sdo),
        .adc_sclk(adc_sclk), .adc_cs_n(adc_cs_n), .adc_raw(adc_raw),
        .data_valid(data_valid), .frame_error(frame_error), .initialized(initialized),
        .sample_strobe(sample_strobe), .sdo_sync(sdo_sync),
        .sample_index(sample_index), .frame_errors(frame_errors), .time_us(time_us),
        .led(led), .gates(gates), .gate_en(gate_en)
    );
    ads7042_model adc (
        .power_reset(power_reset), .cs_n(adc_cs_n), .sclk(adc_sclk),
        .analog_code(analog_code), .inject_error(inject_error), .sdo(adc_sdo),
        .sampled_code(sampled_code), .calibrated(calibrated), .calibration_frame(calibration_frame)
    );
    integer tests = 0, frames = 0, falls = 0, previous_falls = 0, normal_periods = 0;
    integer heartbeat_edges = 0;
    realtime frame_start = 0, previous_start = 0, edge_time = 0, led_time = 0;
    always @(posedge reset) begin previous_falls = 0; led_time = 0; end
    always @(negedge adc_cs_n) if (!reset) begin
        frame_start = $realtime; edge_time = $realtime; falls = 0;
    end
    always @(adc_sclk) if (!reset && !adc_cs_n) begin
        if ($realtime-edge_time != 100) $fatal(1, "SCLK half-period is not 100 ns");
        edge_time = $realtime;
        if (!adc_sclk) falls = falls + 1;
    end
    always @(posedge adc_cs_n) if (!reset && $realtime > 200) begin
        if (falls != 16 && falls != 32) $fatal(1, "Wrong SPI frame length: %0d", falls);
        if ($realtime-frame_start != falls*200+100) $fatal(1, "Wrong CS-low duration");
        if (falls == 16 && previous_falls == 16) begin
            if (frame_start-previous_start != 50000) $fatal(1, "Sample period not 50 us");
            normal_periods = normal_periods + 1;
        end
        previous_falls = falls; previous_start = frame_start; frames = frames+1;
    end
    always @(negedge clk) begin
        if (gates !== 0 || gate_en !== 0) $fatal(1, "Gate outputs enabled in ADC test");
        if (data_valid && frame_error) $fatal(1, "Good and bad frame flags overlap");
        if (sample_strobe !== (data_valid | frame_error)) $fatal(1, "Capture strobe mismatch");
    end
    always @(led) if (!reset && $realtime > 200) begin
        if (led_time != 0 && $realtime-led_time != 250) $fatal(1, "Heartbeat interval wrong");
        led_time = $realtime; heartbeat_edges = heartbeat_edges+1;
    end
    task check_value(input [11:0] code, input [1:0] fault);
        begin
            wait (adc_cs_n === 1); @(negedge clk);
            analog_code = code; inject_error = fault;
            @(negedge adc_cs_n); @(posedge adc_cs_n); @(negedge clk);
            if (fault == 1) begin
                if (!frame_error || data_valid) $fatal(1, "Stuck-high SDO was not rejected");
            end else begin
                if (!data_valid || frame_error) $fatal(1, "Valid frame rejected");
                if (adc_raw !== (fault == 2 ? 12'd0 : code))
                    $fatal(1, "ADC bit alignment: expected %0d got %0d", code, adc_raw);
            end
            tests = tests+1;
            @(negedge clk);
        end
    endtask
    integer i;
    initial begin
        #100; @(negedge clk); reset=0; power_reset=0;
        wait (initialized); @(negedge clk);
        if (!calibrated || data_valid) $fatal(1, "Startup calibration was not discarded");
        check_value(0,0); check_value(1,0); check_value(4095,0);
        check_value(2047,0); check_value(2048,0); check_value(564,0);
        check_value(1862,0); check_value(3385,0); check_value(12'hAAA,0); check_value(12'h555,0);
        for (i=0;i<12;i=i+1) begin check_value(12'h001 << i,0); check_value(~(12'h001 << i),0); end
        check_value(1234,1); check_value(2345,0); check_value(3000,2); check_value(1234,0);
        if (frame_errors != 1) $fatal(1, "Frame error counter wrong");
        // Reset FPGA logic only while ADC remains powered/calibrated.
        @(negedge clk); reset=1; inject_error=0;
        repeat (5) @(negedge clk);
        reset=0;
        wait (initialized); @(negedge clk);
        if (frame_errors != 0 || sample_index != 0) $fatal(1, "Reset counters incorrect");
        check_value(12'hA5C,0); check_value(12'h15A,0);
        if (normal_periods < 30 || heartbeat_edges < 10) $fatal(1, "Insufficient test coverage");
        $display("ADC_TEST_SIM_PASS: %0d values/faults, %0d frames, %0d exact 50us periods; calibration, 5MHz SPI, bit order, FPGA-only reset and disabled gates checked.", tests, frames, normal_periods);
        $finish;
    end
    initial begin #6000000; $fatal(1, "ADC test timeout"); end
endmodule
