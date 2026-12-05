`timescale 1ns/1ps
module arty_60hz_tb;
    reg clk_125mhz=0, reset_btn=0, run_sw=0;
    wire [7:0] gates;
    wire gate_en;
    wire [3:0] led;
    arty_z7_top #(.DEBOUNCE_CYCLES(20), .SIM_MONITOR_FILE("arty_analog_60hz.txt")) dut (
        .clk_125mhz(clk_125mhz), .reset_btn(reset_btn), .run_sw(run_sw),
        .a0_p(1'b0), .a0_n(1'b0), .gates(gates), .gate_en(gate_en), .led(led));
    always #4 clk_125mhz=~clk_125mhz;
    integer minimum_code=4095, maximum_code=0, sample_count=0, period_count=0;
    realtime previous_rise=0;
    always @(posedge dut.clk) begin
        if(dut.data_valid) begin
            if(dut.adc_raw<minimum_code) minimum_code=dut.adc_raw;
            if(dut.adc_raw>maximum_code) maximum_code=dut.adc_raw;
            sample_count++;
        end
        if(dut.fault_latched) $fatal(1,"2-3 V sine caused an ADC fault");
    end
    always @(posedge dut.pwm_a) begin
        if(previous_rise!=0) begin
            if($realtime-previous_rise<9999.999 || $realtime-previous_rise>10000.001)
                $fatal(1,"60 Hz test PWM period changed");
            period_count++;
        end
        previous_rise=$realtime;
    end
    initial begin
        #100000;
        if(!dut.adc_initialized || !dut.polarity_ready || !dut.vg_pol || gate_en)
            $fatal(1,"Positive half-cycle or startup OFF failed");
        run_sw=1; #5000;
        if(!gate_en || dut.ctrl.run_state!=2) $fatal(1,"60 Hz test did not start");
        #(9000000-$realtime);
        if(dut.vg_pol!==0 || !gate_en) $fatal(1,"Negative half-cycle not detected around 2.5 V");
        #(18000000-$realtime);
        if(dut.vg_pol!==1 || !gate_en) $fatal(1,"Next positive half-cycle not detected");
        #(20000000-$realtime);
        if(minimum_code<2450 || minimum_code>2485 || maximum_code<3680 || maximum_code>3725)
            $fatal(1,"Unexpected 2-3 V conversion span: %0d..%0d",minimum_code,maximum_code);
        if(sample_count<5000 || period_count<1900) $fatal(1,"Insufficient 60 Hz coverage");
        run_sw=0; #6000;
        if(gate_en || gates!==0) $fatal(1,"60 Hz controlled stop failed");
        previous_rise=0;
        run_sw=1; #5000;
        if(!gate_en) $fatal(1,"Clock-loss test did not arm");
        force dut.locked=0; #1;
        if(gate_en || gates!==0) $fatal(1,"Clock loss did not suppress outputs");
        $display("PASS: 60 Hz 2-3 V sine, midpoint polarity changes, 100 kHz periods=%0d, ADC samples=%0d, span=%0d..%0d, controlled stop and clock-loss override",period_count,sample_count,minimum_code,maximum_code);
        $finish;
    end
    initial begin #21000000; $fatal(1,"60 Hz simulation timeout"); end
endmodule
