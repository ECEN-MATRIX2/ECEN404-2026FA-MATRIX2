`timescale 1ns/1ps
// Qualifies the carrier's offset AC sense input. This is not a power-stage monitor.
module input_guard #(
    parameter integer MIN_CODE=2144, MAX_CODE=3498, // nominal 1.90..3.10 V at connector
    parameter integer MID_CODE=2821, HYST=8, LOW_PEAK=2539, HIGH_PEAK=3103,
    parameter integer HALF_MIN=769000, HALF_MAX=910000, // about 55..65 Hz at 100 MHz
    parameter integer GOOD_HALVES=8, ADC_TIMEOUT=25000
)(
    input wire clk, reset, initialized, data_valid, frame_error,
    input wire [11:0] adc_raw,
    output reg ready=0,
    output reg [7:0] reason=0,
    output reg [3:0] good_halves=0
);
    integer sample_age=0, half_age=0;
    reg pol_seen=0, half_seen=0, pol=0, candidate=0;
    reg [1:0] votes=0;
    reg [11:0] low_code=4095, high_code=0;
    wire above=adc_raw > MID_CODE+HYST;
    wire below=adc_raw < MID_CODE-HYST;
    wire in_range=adc_raw>=MIN_CODE && adc_raw<=MAX_CODE;
    wire crossing=data_valid && in_range && (above || below) &&
                  candidate==above && votes==2 && (!pol_seen || pol!=above);
    wire period_ok=half_age>=HALF_MIN && half_age<=HALF_MAX;
    wire amplitude_ok=pol ? high_code>=HIGH_PEAK : low_code<=LOW_PEAK;
    always @(posedge clk) begin
        if(reset) begin
            ready<=0; reason<=0; good_halves<=0; sample_age<=0; half_age<=0;
            pol_seen<=0; half_seen<=0; pol<=0; candidate<=0; votes<=0;
            low_code<=4095; high_code<=0;
        end else if(reason!=0) ready<=0;
        else begin
            if(!initialized) sample_age<=0;
            else if(data_valid) sample_age<=0;
            else if(sample_age<ADC_TIMEOUT) sample_age<=sample_age+1;
            if(initialized && frame_error) begin reason[0]<=1; ready<=0; end
            if(initialized && sample_age>=ADC_TIMEOUT-1 && !data_valid) begin
                reason[1]<=1; ready<=0;
            end
            if(half_age<=HALF_MAX) half_age<=half_age+1;
            if(half_seen && half_age>=HALF_MAX && !crossing) begin
                if(ready) begin reason[3]<=1; ready<=0; end
                else begin good_halves<=0; half_seen<=0; end
            end
            if(data_valid) begin
                if(!in_range) begin
                    if(ready) begin reason[2]<=1; ready<=0; end
                    else begin
                        good_halves<=0; pol_seen<=0; half_seen<=0; votes<=0;
                        low_code<=4095; high_code<=0;
                    end
                end else begin
                    if(adc_raw<low_code) low_code<=adc_raw;
                    if(adc_raw>high_code) high_code<=adc_raw;
                    if(above || below) begin
                        if(candidate!=above) begin candidate<=above; votes<=1; end
                        else if(votes<3) votes<=votes+1'b1;
                    end else votes<=0;
                    if(crossing) begin
                        pol_seen<=1; pol<=above; half_age<=0;
                        low_code<=adc_raw; high_code<=adc_raw;
                        if(pol_seen) begin
                            half_seen<=1;
                            if(half_seen) begin
                                if(period_ok && amplitude_ok) begin
                                    if(good_halves<GOOD_HALVES) good_halves<=good_halves+1'b1;
                                    if(good_halves>=GOOD_HALVES-1) ready<=1;
                                end else if(ready) begin
                                    if(!period_ok) reason[3]<=1;
                                    if(!amplitude_ok) reason[4]<=1;
                                    ready<=0;
                                end else good_halves<=0;
                            end
                        end
                    end
                end
            end
        end
    end
endmodule
