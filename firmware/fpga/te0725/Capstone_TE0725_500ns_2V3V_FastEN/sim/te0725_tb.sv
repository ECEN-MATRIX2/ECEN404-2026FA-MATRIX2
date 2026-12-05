`timescale 1ns/1ps
module te0725_tb;
    reg clk=0, clock_ok=0, reset_request=0, run_request=1;
    reg [11:0] analog_code=3150;
    reg [1:0] inject_error=0;
    tri1 adc_sdo;
    wire adc_cs_n,adc_sclk,gate_en,led;
    wire [7:0] gates;
    wire [11:0] adc_raw,sampled_code;
    wire data_valid,frame_error,initialized,sample_strobe,sdo_sync;
    wire fault_latched,vg_pol,polarity_ready,off_seen,run_filtered;
    wire pwm_a,pwm_b,left_busy,right_busy,reset_active;
    wire [31:0] sample_index,frame_errors,time_us;
    reg test_passed=0;
    integer samples=0,period_checks=0,width_checks=0,phase_checks=0;
    realtime rise_a=0,rise_b=0,last_a=0;
    always #5 clk=~clk;
    te0725_control_core #(.DEBOUNCE_CYCLES(20),.ADC_STARTUP_CYCLES(100)) dut (.*);
    ads7042_model model(.power_reset(reset_request || !clock_ok),.cs_n(adc_cs_n),
        .sclk(adc_sclk),.analog_code(analog_code),.inject_error(inject_error),
        .sdo(adc_sdo),.sampled_code(sampled_code),.calibrated(),.calibration_frame());
    always @(posedge clk) begin
        #1;
        if(data_valid) begin
            samples++;
            if(adc_raw !== sampled_code) $fatal(1,"SPI data mismatch: %d / %d",adc_raw,sampled_code);
        end
        if((reset_active || fault_latched) && (gate_en || gates!==0))
            $fatal(1,"Reset/fault failed to inhibit physical outputs");
        if(!gate_en) begin rise_a=0; rise_b=0; last_a=0; end
        if(gate_en && ((&gates[7:4]) || (&gates[3:0])))
            $fatal(1,"Both complete switches on in one leg");
    end
    always @(posedge pwm_a) begin
        if(last_a!=0) begin
            if($realtime-last_a!=10000) $fatal(1,"PWM period differs from 10 us");
            period_checks++;
        end
        rise_a=$realtime; last_a=$realtime;
    end
    always @(posedge pwm_b) begin
        rise_b=$realtime;
        if(rise_a!=0) begin
            if($realtime-rise_a!=5000) $fatal(1,"A/B request offset differs from 5 us");
            phase_checks++;
        end
    end
    always @(negedge pwm_a) begin
        #0.001;
        if(rise_a!=0 && dut.ctrl.run_state==2 && gate_en) begin
            if($realtime-rise_a<2500 || $realtime-rise_a>2500.002) $fatal(1,"A width differs from 2.5 us");
            width_checks++;
        end
    end
    always @(negedge pwm_b) begin
        #0.001;
        if(rise_b!=0 && dut.ctrl.run_state==2 && gate_en) begin
            if($realtime-rise_b<2500 || $realtime-rise_b>2500.002) $fatal(1,"B width differs from 2.5 us");
            width_checks++;
        end
    end
    integer table_sequences=0,positive_sequences=0,negative_sequences=0;
    task automatic audit_leg(input bit right_leg);
        bit pol,to_ls,aborted;
        reg [3:0] expected[0:3],actual;
        pol=vg_pol; to_ls=right_leg ? !pwm_b : !pwm_a;
        if(pol && to_ls) begin
            expected[0]=4'b1101; expected[1]=4'b0101; expected[2]=4'b0111; expected[3]=4'b0011;
        end else if(pol) begin
            expected[0]=4'b0111; expected[1]=4'b0101; expected[2]=4'b1101; expected[3]=4'b1100;
        end else if(to_ls) begin
            expected[0]=4'b1110; expected[1]=4'b1010; expected[2]=4'b1011; expected[3]=4'b0011;
        end else begin
            expected[0]=4'b1011; expected[1]=4'b1010; expected[2]=4'b1110; expected[3]=4'b1100;
        end
        aborted=0;
        for(int cycle=0;cycle<200;cycle++) begin
            #0.001;
            if(!gate_en) begin aborted=1; break; end
            actual=right_leg ? gates[3:0] : gates[7:4];
            if(actual!==expected[cycle/50])
                $fatal(1,"500 ns sequence error: leg %d cycle %d expected %b got %b",right_leg,cycle,expected[cycle/50],actual);
            @(posedge clk);
        end
        if(!aborted) begin
            #0.001;
            if(right_leg ? right_busy : left_busy) $fatal(1,"Sequence exceeds 2 us");
            table_sequences++;
            if(pol) positive_sequences++; else negative_sequences++;
        end
    endtask
    always @(posedge left_busy) audit_leg(0);
    always @(posedge right_busy) audit_leg(1);
    task automatic clear_and_arm;
        @(negedge clk); run_request=0; reset_request=1;
        #100; reset_request=0;
        #260000;
        if(fault_latched || !initialized || !polarity_ready || !off_seen) $fatal(1,"Reset/rearm did not complete");
        @(negedge clk); run_request=1;
        #1000;
        if(!gate_en || !run_filtered) $fatal(1,"Restart failed");
    endtask
    realtime enable_time;
    initial begin
        #100; clock_ok=1;
        #300000;
        if(gate_en || gates!==0 || off_seen) $fatal(1,"Started with RUN already high");
        if(adc_raw!=3150 || !polarity_ready || !vg_pol || fault_latched)
            $fatal(1,"Positive input not acquired with 50 us sampling");
        @(negedge clk); run_request=0;
        #1000;
        force dut.initialized=0;
        @(negedge clk); enable_time=$realtime; run_request=1;
        @(posedge gate_en); #0.001;
        if($realtime-enable_time>30.002 || gates!==0 || run_filtered)
            $fatal(1,"FastEN did not assert before debounce with gates held low");
        #1000;
        if(gates!==0 || pwm_a || pwm_b) $fatal(1,"PWM started without ADC initialization");
        run_request=0; #100;
        if(gate_en || gates!==0) $fatal(1,"Stop during ADC wait failed");
        release dut.initialized;
        #1000; run_request=1;
        #200000;
        if(!gate_en || fault_latched) $fatal(1,"Normal positive run failed");
        analog_code=2480;
        #200000;
        if(vg_pol || !gate_en || fault_latched) $fatal(1,"Negative polarity failed");
        // Inside the +/-8-count hysteresis band, hold prior polarity.
        analog_code=2821;
        #160000;
        if(vg_pol) $fatal(1,"Midpoint hysteresis failed");
        @(posedge left_busy); #123; run_request=0;
        #6000;
        if(gate_en || gates!==0) $fatal(1,"Controlled park failed");
        analog_code=3150;
        clear_and_arm();
        #5000; inject_error=1;
        #60000;
        if(!fault_latched || gate_en || gates!==0 || frame_errors==0)
            $fatal(1,"ADC framing error did not latch a fault");
        inject_error=0;
        #60000;
        if(!fault_latched || gate_en) $fatal(1,"Fault did not remain latched");
        clear_and_arm();
        force dut.data_valid=0;
        #260000;
        if(!fault_latched || gate_en || gates!==0) $fatal(1,"ADC timeout fault failed");
        release dut.data_valid;
        clear_and_arm();
        analog_code=0;
        #60000;
        if(!fault_latched || gate_en || gates!==0) $fatal(1,"ADC low-rail fault failed");
        analog_code=4095;
        @(negedge clk); run_request=0; reset_request=1;
        #100; reset_request=0;
        #260000;
        if(!fault_latched || gate_en || gates!==0) $fatal(1,"ADC high-rail fault failed");
        analog_code=3150;
        clear_and_arm();
        @(negedge clk); reset_request=1; #1;
        if(gate_en || gates!==0) $fatal(1,"Reset did not immediately mask outputs");
        reset_request=0; run_request=0;
        #260000; run_request=1;
        #1000;
        @(negedge clk); clock_ok=0; #1;
        if(gate_en || gates!==0) $fatal(1,"Clock lock loss did not mask outputs");
        #100; clock_ok=1;
        #260000;
        if(gate_en || off_seen) $fatal(1,"Clock recovery restarted with RUN high");
        run_request=0; #1000; run_request=1; #1000;
        if(!gate_en || fault_latched) $fatal(1,"Clock recovery/off rearm failed");
        run_request=0; #6000;
        if(samples<30 || period_checks<40 || phase_checks<40 || width_checks<80 ||
            positive_sequences<50 || negative_sequences<50) $fatal(1,"Insufficient test coverage");
        $display("TE0725_SIM_PASS: samples=%0d periods=%0d widths=%0d phase_offsets=%0d sequences=%0d positive=%0d negative=%0d",samples,period_checks,width_checks,phase_checks,table_sequences,positive_sequences,negative_sequences);
        test_passed=1;
        $finish;
    end
    initial begin #6000000; $fatal(1,"TE0725 integration test timed out"); end
endmodule
