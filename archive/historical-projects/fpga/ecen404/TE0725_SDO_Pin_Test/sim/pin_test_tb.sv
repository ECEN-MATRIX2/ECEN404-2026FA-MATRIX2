`timescale 1ns/1ps
// Simulation-only replacement for the JTAG ILA; never add to synthesis sources.
module sdo_pin_ila(input wire clk, input wire probe0, input wire [31:0] probe1);
endmodule
module pin_test_tb;
    reg clk=0, sdo=0;
    wire cs_n, sclk, led, gate_en;
    wire [7:0] gates;
    always #5 clk=~clk;
    te0725_sdo_pin_test dut(.clk_100mhz(clk),.adc_sdo(sdo),
        .adc_cs_n(cs_n),.adc_sclk(sclk),.led(led),.gate_en(gate_en),.gates(gates));
    always @(negedge clk) begin
        if(cs_n !== 1 || sclk !== 0 || gate_en !== 0 || gates !== 0)
            $fatal(1,"Diagnostic output levels incorrect");
    end
    task check_level(input bit level);
        @(negedge clk); sdo=level;
        repeat(4) @(negedge clk);
        if(led !== level || dut.sdo_level !== level)
            $fatal(1,"SDO input not observed after synchronization");
    endtask
    initial begin
        check_level(0); check_level(1); check_level(0); check_level(1);
        if(dut.test_ticks < 10) $fatal(1,"Diagnostic clock counter not running");
        $display("SDO_PIN_TEST_SIM_PASS: low/high input, LED, clock, and static outputs checked.");
        $finish;
    end
    initial begin #10000; $fatal(1,"Timeout"); end
endmodule
