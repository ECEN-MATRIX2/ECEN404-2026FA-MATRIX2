`timescale 1ns/1ps
module sdo_timing_tb;
    reg clk=0, reset=1;
    reg test_passed=0;
    always #5 clk=~clk;
    reg [11:0] code=0;
    reg [1:0] inject_error=0;
    reg tail_bad=0;
    wire serial, sdo, cs, sclk, initialized, valid, error;
    wire old_cs, old_sclk, old_initialized, old_valid, old_error;
    wire [11:0] raw, old_raw;
    assign sdo=tail_bad && !cs && stim.falling_edges>=14 ? 1'b1 : serial;
    adc_bench_reader #(.STARTUP_CYCLES(10),.CS_HIGH_CYCLES(20)) revised(
        .clk(clk),.reset(reset),.adc_sdo(sdo),.adc_sclk(sclk),.adc_cs_n(cs),
        .adc_raw(raw),.data_valid(valid),.initialized(initialized),.frame_error(error),.adc_sdo_sync());
    adc_bench_reader_legacy #(.STARTUP_CYCLES(10),.CS_HIGH_CYCLES(20)) legacy(
        .clk(clk),.reset(reset),.adc_sdo(sdo),.adc_sclk(old_sclk),.adc_cs_n(old_cs),
        .adc_raw(old_raw),.data_valid(old_valid),.initialized(old_initialized),.frame_error(old_error),.adc_sdo_sync());
    ads7042_model #(.TRAILING_ZERO_DELAY_NS(110)) stim(
        .power_reset(reset),.cs_n(cs),.sclk(sclk),.analog_code(code),.inject_error(inject_error),
        .sdo(serial),.sampled_code(),.calibrated(),.calibration_frame());
    always @(posedge clk) begin
        #1;
        if(cs!==old_cs || sclk!==old_sclk) $fatal(1,"SPI output timing changed");
    end
    task automatic wait_result;
        @(negedge cs);
        do begin @(posedge clk); #2; end while(!valid && !error);
    endtask
    integer legacy_rejections=0;
    initial begin
        #35; reset=0;
        wait(initialized); #2;
        for(integer c=0;c<4096;c=c+1) begin
            code=c;
            wait_result();
            if(!valid || error || raw!==code) $fatal(1,"Late-tail code %d rejected/misread: %d",c,raw);
            if(old_error) legacy_rejections++;
            if(old_error !== code[0] || old_valid === code[0])
                $fatal(1,"Legacy behavior differs from odd-code failure prediction, code=%d",c);
        end
        inject_error=1;
        wait_result();
        if(valid || !error) $fatal(1,"Stuck-high SDO was accepted");
        inject_error=0; tail_bad=1;
        wait_result();
        if(valid || !error) $fatal(1,"Persistent trailing-one fault was accepted");
        tail_bad=0; code=12'h8b9;
        wait_result();
        if(!valid || error || raw!==code) $fatal(1,"Reader failed to recover after injected error");
        $display("SDO_TIMING_SWEEP_PASS: 4096 codes, legacy rejected %0d, new rejected 0; stuck-high and trailing-one faults still detected",legacy_rejections);
        test_passed=1;
        $finish;
    end
    initial begin #20000000; $fatal(1,"Timeout"); end
endmodule

module sdo_capture_replay_tb;
    reg clk=0, reset=1, replay_sdo=0;
    reg test_passed=0;
    string capture_path="observed_sdo.mem";
    reg samples[0:330];
    always #5 clk=~clk;
    wire cs,sclk,initialized,valid,error,old_valid,old_error;
    wire [11:0] raw,old_raw;
    adc_bench_reader #(.STARTUP_CYCLES(10),.CS_HIGH_CYCLES(20)) revised(
        .clk(clk),.reset(reset),.adc_sdo(1'b0),.adc_sclk(sclk),.adc_cs_n(cs),
        .adc_raw(raw),.data_valid(valid),.initialized(initialized),.frame_error(error),.adc_sdo_sync());
    adc_bench_reader_legacy #(.STARTUP_CYCLES(10),.CS_HIGH_CYCLES(20)) legacy(
        .clk(clk),.reset(reset),.adc_sdo(1'b0),.adc_sclk(),.adc_cs_n(),
        .adc_raw(old_raw),.data_valid(old_valid),.initialized(),.frame_error(old_error),.adc_sdo_sync());
    initial begin
        if($value$plusargs("CAPTURE=%s",capture_path)) begin end
        $readmemb(capture_path,samples);
        #35; reset=0;
        wait(initialized);
        @(negedge cs); #1;
        replay_sdo=samples[0];
        force revised.sdo_sync=replay_sdo;
        force legacy.sdo_sync=replay_sdo;
        for(integer i=1;i<=330;i=i+1) begin
            @(posedge clk); #1; replay_sdo=samples[i];
        end
        #1;
        if(!old_error || old_valid) $fatal(1,"Real capture did not reproduce old failure");
        if(error || !valid || raw!==12'd2233) $fatal(1,"Real capture failed revised reader: %d",raw);
        $display("SDO_CAPTURE_REPLAY_PASS: exact ILA SDO trace, legacy frame_error=1; revised data_valid=1, code=2233");
        test_passed=1;
        $finish;
    end
    initial begin #20000; $fatal(1,"Timeout"); end
endmodule
