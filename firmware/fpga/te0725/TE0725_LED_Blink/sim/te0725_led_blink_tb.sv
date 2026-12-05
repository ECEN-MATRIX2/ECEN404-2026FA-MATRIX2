`timescale 1ns / 1ps
module te0725_led_blink_tb;
    reg clk = 0;
    always #5 clk = ~clk; // Same 100 MHz clock as the module.
    wire led_fast, led_single, led_hardware;
    te0725_led_blink #(.HALF_PERIOD_CYCLES(8)) fast (
        .clk_100mhz(clk), .led(led_fast));
    te0725_led_blink #(.HALF_PERIOD_CYCLES(1)) single_cycle (
        .clk_100mhz(clk), .led(led_single));
    te0725_led_blink hardware_default (
        .clk_100mhz(clk), .led(led_hardware));
    integer cycle;
    integer edges = 0;
    time last_edge = 0;

    always @(led_fast) begin
        if ($time > 1) begin
            if (edges > 0 && ($time - last_edge) != 80)
                $fatal(1, "Blink half-period is not 8 clock cycles");
            last_edge = $time;
            edges = edges + 1;
        end
    end

    initial begin
        #1;
        if ({led_fast, led_single, led_hardware} !== 3'b000)
            $fatal(1, "LEDs must initialize OFF");
        if (hardware_default.HALF_PERIOD_CYCLES != 200_000_000)
            $fatal(1, "Hardware half-period must be 2 seconds at 100 MHz");
        for (cycle = 1; cycle <= 80; cycle = cycle + 1) begin
            @(posedge clk);
            #1;
            if (led_fast !== ((cycle / 8) % 2 != 0))
                $fatal(1, "Wrong fast LED state at cycle %0d", cycle);
            if (led_single !== (cycle % 2 != 0))
                $fatal(1, "Wrong single-cycle LED state at cycle %0d", cycle);
            if (led_hardware !== 1'b0)
                $fatal(1, "Hardware LED toggled prematurely");
        end
        if (edges != 10) $fatal(1, "Expected ten accelerated LED transitions");
        $display("PASS: LED initialization, half-period, repeated toggles and hardware divider checked.");
        $finish;
    end
    initial begin
        #2000;
        $fatal(1, "Simulation watchdog expired");
    end
endmodule
