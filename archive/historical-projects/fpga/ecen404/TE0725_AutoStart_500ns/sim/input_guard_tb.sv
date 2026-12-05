`timescale 1ns/1ps
module input_guard_tb;
    reg clk=0,reset=1,initialized=1,data_valid=1,frame_error=0;
    reg [11:0] adc_raw=0;
    wire ready;
    wire [7:0] reason;
    wire [3:0] good_halves;
    reg test_passed=0;
    integer checks=0;
    always #5 clk=~clk;
    input_guard #(.HALF_MIN(80),.HALF_MAX(120),.ADC_TIMEOUT(40)) dut(.*);
    task automatic ticks(input integer n);
        repeat(n) begin @(posedge clk); #1; end
    endtask
    task automatic restart;
        @(negedge clk); reset=1; frame_error=0; data_valid=1; adc_raw=0;
        ticks(2); @(negedge clk); reset=0;
    endtask
    task automatic halves(input integer n, length, lowval, highval);
        for(integer i=0;i<n;i++) begin
            @(negedge clk); adc_raw=(i%2) ? highval : lowval;
            ticks(length);
        end
    endtask
    task automatic expect_wait;
        if(ready || reason!=0) $fatal(1,"Invalid startup signal armed/faulted: %h",reason);
        checks++;
    endtask
    task automatic arm;
        restart(); halves(11,100,2300,3300);
        if(!ready || reason) $fatal(1,"Valid qualification failed: good=%d reason=%h",good_halves,reason);
        checks++;
    endtask
    initial begin
        restart(); ticks(1000); expect_wait(); // absent / zero input waits
        adc_raw=2821; ticks(1000); expect_wait(); // DC cannot arm
        restart(); halves(20,60,2300,3300); expect_wait(); // too fast
        restart(); halves(20,150,2300,3300); expect_wait(); // too slow
        restart(); halves(20,100,2700,2950); expect_wait(); // insufficient excursion
        restart(); halves(20,100,2000,3600); expect_wait(); // outside window
        restart(); halves(9,100,2300,3300); expect_wait(); // fewer than eight complete halves
        arm(); adc_raw=0; ticks(2);
        if(!reason[2] || ready) $fatal(1,"Range fault missing");
        halves(20,100,2300,3300);
        if(!reason[2] || ready) $fatal(1,"Fault retried without reset");
        arm(); ticks(130);
        if(!reason[3] || ready) $fatal(1,"Missing crossing did not fault");
        arm(); @(negedge clk); adc_raw=2950; ticks(100);
        @(negedge clk); adc_raw=2700; ticks(100);
        if(!reason[4] || ready) $fatal(1,"Lost amplitude did not fault");
        arm(); @(negedge clk); adc_raw=3300; ticks(5);
        data_valid=0; ticks(45);
        if(!reason[1] || ready) $fatal(1,"Stale ADC did not fault");
        restart(); frame_error=1; data_valid=0; ticks(2);
        if(!reason[0] || ready) $fatal(1,"Pre-start ADC framing error did not fault");
        $display("INPUT_GUARD_SIM_PASS: startup rejection, eight-half qualification, range/frequency/amplitude/frame/stale faults, no auto retry (%0d checks)",checks);
        test_passed=1; $finish;
    end
    initial begin #1000000; $fatal(1,"Guard test timeout"); end
endmodule
