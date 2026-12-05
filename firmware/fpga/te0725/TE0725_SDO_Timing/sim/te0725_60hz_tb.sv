`timescale 1ns/1ps
module te0725_60hz_tb;
    reg clk=0, clock_ok=0, reset_request=0, run_request=0;
    reg [11:0] analog_code=2821;
    tri1 adc_sdo;
    wire adc_cs_n,adc_sclk,gate_en,led;
    wire [7:0] gates;
    wire [11:0] adc_raw,sampled_code;
    wire data_valid,frame_error,initialized,sample_strobe,sdo_sync;
    wire fault_latched,vg_pol,polarity_ready,off_seen,run_filtered;
    wire pwm_a,pwm_b,left_busy,right_busy,reset_active;
    wire [31:0] sample_index,frame_errors,time_us;
    reg test_passed=0;
    real connector_voltage;
    integer minimum=4095,maximum=0,samples=0,crossings=0,periods=0;
    realtime last_a=0;
    always #5 clk=~clk;
    // Hardware timing defaults, including the full 10 ms ON/OFF debounce.
    te0725_control_core dut(.*);
    ads7042_model model(.power_reset(reset_request || !clock_ok),.cs_n(adc_cs_n),
        .sclk(adc_sclk),.analog_code(analog_code),.inject_error(2'b00),
        .sdo(adc_sdo),.sampled_code(sampled_code),.calibrated(),.calibration_frame());
    // Model the intended connector signal and carrier divider; no analog RC,
    // op-amp error, gate-driver delay or power-stage behavior is modeled.
    initial forever begin
        connector_voltage=2.5+0.5*$sin(6.283185307179586*60.0*$realtime/1.0e9);
        analog_code=$rtoi(connector_voltage*4096.0/3.63);
        #1000;
    end
    always @(posedge clk) begin
        #1;
        if(data_valid) begin
            samples++;
            if(adc_raw!==sampled_code) $fatal(1,"Sine SPI decode mismatch");
            if(adc_raw<minimum) minimum=adc_raw;
            if(adc_raw>maximum) maximum=adc_raw;
            if(adc_raw<2250 || adc_raw>3392) $fatal(1,"2-3 V sine outside expected ADC range");
        end
        if(fault_latched || frame_error || frame_errors!=0) $fatal(1,"Unexpected fault during nominal sine");
        if(!gate_en) last_a=0;
    end
    always @(vg_pol) if(polarity_ready) begin
        crossings++;
        if(vg_pol && adc_raw<=2829) $fatal(1,"Positive crossing below upper threshold");
        if(!vg_pol && adc_raw>=2813) $fatal(1,"Negative crossing above lower threshold");
    end
    always @(posedge pwm_a) begin
        if(last_a!=0) begin
            if($realtime-last_a!=10000) $fatal(1,"60 Hz input changed 100 kHz carrier period");
            periods++;
        end
        last_a=$realtime;
    end
    initial begin
        #100; clock_ok=1;
        #11000000;
        if(!off_seen || gate_en || gates!==0) $fatal(1,"Full OFF qualification failed");
        run_request=1;
        #40;
        if(!gate_en || gates!==0 || run_filtered) $fatal(1,"FastEN failed before full ON debounce");
        #11000000;
        if(!run_filtered || !gate_en) $fatal(1,"Full ON qualification failed");
        #28000000;
        run_request=0;
        #6000;
        if(gate_en || gates!==0) $fatal(1,"60 Hz test stop failed");
        if(samples<900 || minimum<2250 || minimum>2260 || maximum<3380 || maximum>3390 || crossings<5 || periods<2500)
            $fatal(1,"Insufficient 60 Hz coverage: samples=%d min=%d max=%d crossings=%d periods=%d",samples,minimum,maximum,crossings,periods);
        $display("TE0725_60HZ_SIM_PASS: samples=%0d ADC_min=%0d ADC_max=%0d polarity_crossings=%0d PWM_periods=%0d",samples,minimum,maximum,crossings,periods);
        test_passed=1;
        $finish;
    end
    initial begin #52000000; $fatal(1,"60 Hz test timed out"); end
endmodule
