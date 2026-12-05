#pragma once
#include <stdint.h>
#include <math.h>

// Main-loop samples only; caller protects push/reset from the fault IRQ.
// mark() runs AFTER gate shutdown, never performs SPI/ADC/formatting, and
// preserves the first edge. Sample timestamps, not loop rate, define coverage.
namespace diagnostic {
struct Sample {
    uint32_t us=0,phaseAgeUs=0;
    float vm=0,phase=0,duty=0;
    uint16_t vmAdc=0;
    bool vmValid=false,phaseValid=false;
};
struct Recorder {
    static constexpr unsigned PRE=128,POST=32;
    Sample pre[PRE],post[POST];
    unsigned next=0,count=0,postCount=0;
    volatile bool latched=false;
    volatile uint32_t atUs=0,event=0;
    void mark(uint32_t now) {
        if(latched)return;
        atUs=now;++event;latched=true;
    }
    void reset() {next=count=postCount=0;latched=false;}
    void push(const Sample& s) {
        if(latched) {if(postCount<POST)post[postCount++]=s;}
        else {pre[next]=s;next=(next+1)%PRE;if(count<PRE)++count;}
    }
    bool ready() const {return latched && postCount==POST;}
    unsigned size() const {return count+postCount;}
    const Sample& get(unsigned i) const {
        return i<count?pre[(next+PRE-count+i)%PRE]:post[i-count];
    }
};
struct Range {
    float low=INFINITY,high=-INFINITY,phasePeak=0;
    unsigned vmSamples=0,phaseSamples=0;
    void add(const Sample& s) {
        if(s.vmValid && isfinite(s.vm)){low=fminf(low,s.vm);high=fmaxf(high,s.vm);++vmSamples;}
        if(s.phaseValid && isfinite(s.phase)){phasePeak=fmaxf(phasePeak,s.phase);++phaseSamples;}
    }
};
}
