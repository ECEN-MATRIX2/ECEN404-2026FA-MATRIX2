`timescale 1ns/1ps
module te0725_auto_tb;
    reg clk=0,clock_ok=0,reset_request=0,stop_command=0;
    reg [11:0] analog_code=0;
    reg [1:0] inject_error=0;
    integer stimulus=0;
    tri1 adc_sdo;
    wire adc_cs_n,adc_sclk,gate_en,led;
    wire [7:0] gates,fault_reason;
    wire [11:0] adc_raw,sampled_code;
    wire data_valid,frame_error,initialized,sample_strobe,sdo_sync;
    wire fault_latched,vg_pol,polarity_ready,input_ready,run_filtered;
    wire pwm_a,pwm_b,left_busy,right_busy,reset_active;
    wire [3:0] good_halves;
    wire [31:0] sample_index,frame_errors,time_us;
    reg test_passed=0;
    integer samples=0,period_checks=0,width_checks=0,phase_checks=0;
    realtime rise_a=0,rise_b=0,last_a=0;
    always #5 clk=~clk;
    // Only power-up settling is shortened; real 100 MHz clock, 60 Hz sine,
    // eight half-cycle qualification and all PWM/ADC timings are unchanged.
    te0725_auto_core #(.ADC_STARTUP_CYCLES(100)) dut(.*);
    // Reproduce the trailing-zero delay observed on the user's board.
    ads7042_model #(.TRAILING_ZERO_DELAY_NS(130)) model(
        .power_reset(reset_request || !clock_ok),.cs_n(adc_cs_n),.sclk(adc_sclk),
        .analog_code(analog_code),.inject_error(inject_error),.sdo(adc_sdo),
        .sampled_code(sampled_code),.calibrated(),.calibration_frame());
    always begin
        #10000;
        case(stimulus)
          0: analog_code=0;
          1: analog_code=$rtoi(2821.0+564.0*$sin(6.283185307179586*60.0*$realtime/1.0e9));
          2: analog_code=2821;
        endcase
    end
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
    integer tick_count=0, a_tick=-1, b_tick=-1;
    reg prev_a=0, prev_b=0;
    always @(posedge clk) begin
        #1; tick_count++;
        // Observe settled requests; ignore zero-time comparator delta glitches.
        if(!gate_en || dut.ctrl.run_state!=2) begin
            prev_a=0; prev_b=0; a_tick=-1; b_tick=-1;
        end else begin
            if(pwm_a && !prev_a) begin
                if(a_tick>=0) begin
                    if(tick_count-a_tick!=1000) $fatal(1,"PWM period differs from 10 us");
                    period_checks++;
                end
                a_tick=tick_count;
            end
            if(pwm_b && !prev_b) begin
                if(a_tick>=0) begin
                    if(tick_count-a_tick!=500) $fatal(1,"A/B request offset differs from 5 us");
                    phase_checks++;
                end
                b_tick=tick_count;
            end
            if(!pwm_a && prev_a && a_tick>=0) begin
                if(tick_count-a_tick!=250) $fatal(1,"A request width differs from 2.5 us");
                width_checks++;
            end
            if(!pwm_b && prev_b && b_tick>=0) begin
                if(tick_count-b_tick!=250) $fatal(1,"B request width differs from 2.5 us");
                width_checks++;
            end
            prev_a=pwm_a; prev_b=pwm_b;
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

    task automatic reset_held;
        @(negedge clk); stop_command=1; reset_request=1;
        #100; reset_request=0;
        wait(input_ready); #200000;
        if(gate_en || gates!==0 || fault_latched) $fatal(1,"Reset under STOP did not stay off");
        @(negedge clk); stop_command=0;
        wait(gate_en); #200000;
    endtask
    initial begin
        #100; clock_ok=1;
        #1000000;
        if(gate_en || fault_latched || input_ready) $fatal(1,"Absent signal must wait");
        stimulus=2; #1000000;
        if(gate_en || fault_latched || input_ready) $fatal(1,"DC must not arm");
        stimulus=1; wait(gate_en);
        if(!input_ready || fault_latched || good_halves!=8) $fatal(1,"Autostart qualification failed");
        #20000000; // both 60 Hz polarities and many switching cycles
        if(!led || frame_errors || fault_latched) $fatal(1,"Healthy run indication or ADC error");
        @(posedge left_busy); #123; stop_command=1;
        #6000;
        if(gate_en || gates!==0) $fatal(1,"Controlled stop failed");
        stop_command=0; wait(gate_en); #100000;
        inject_error=1; #60000;
        if(!fault_reason[0] || gate_en || gates!==0 || led || frame_errors==0)
            $fatal(1,"Framing fault failed to shut down");
        inject_error=0; #100000;
        if(!fault_latched || gate_en) $fatal(1,"Fault automatically retried");
        reset_held();
        stimulus=0; #70000;
        if(!fault_reason[2] || gate_en || gates!==0) $fatal(1,"Input removal failed to stop");
        stimulus=1; #100000;
        if(!fault_latched || gate_en) $fatal(1,"Signal return restarted a faulted board");
        reset_held();
        @(negedge clk); clock_ok=0; #1;
        if(gate_en || gates!==0) $fatal(1,"Lost lock failed to mask outputs");
        #100; clock_ok=1; #1000000;
        if(!fault_reason[5] || gate_en || led) $fatal(1,"Clock-loss fault was not retained");
        reset_held();
        @(negedge clk); reset_request=1; #1;
        if(gate_en || gates!==0) $fatal(1,"Reset mask failed");
        if(samples<3000 || period_checks<1000 || positive_sequences<100 || negative_sequences<100)
            $fatal(1,"Insufficient integration coverage");
        $display("TE0725_AUTOSTART_SIM_PASS: samples=%0d periods=%0d widths=%0d phases=%0d positive_sequences=%0d negative_sequences=%0d",samples,period_checks,width_checks,phase_checks,positive_sequences,negative_sequences);
        test_passed=1; $finish;
    end
    initial begin #500000000; $fatal(1,"Autostart integration timeout"); end
endmodule
