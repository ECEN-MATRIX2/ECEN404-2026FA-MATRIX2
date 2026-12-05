#pragma once
#include <stdint.h>

// Software-triggered ADC conversions are admitted only inside a settled PWM
// interval. Qualification covers the WHOLE conversion, not just its start.
// At 20 kHz each period is 50 us. The TMC6200 specifies up to 4 us settling;
// use 5 us separation from both edges, and reserve 6 us for a 56-cycle ADC
// acquisition + 12-bit conversion (68 clocks at 21 MHz) and launch overhead.
namespace sampling {
constexpr uint32_t PWM_US=50, GUARD_US=5, CONVERSION_US=6;
constexpr uint32_t PRELOAD_SETTLE_US=PWM_US+GUARD_US;
struct Frame {uint32_t epoch,changedUs,compare;int sector;};
inline uint32_t ticksForUs(uint32_t period,uint32_t us) {
    return (period*us+PWM_US-1)/PWM_US;
}
inline unsigned region(uint32_t count,uint32_t compare,uint32_t period,uint32_t reserve=0) {
    if(!period || compare>=period || count>=period)return 0;
    const uint32_t guard=ticksForUs(period,GUARD_US);
    // Never accept a conversion across rollover or the high-side falling edge.
    if(count<guard || uint64_t(count)+reserve+guard>period)return 0;
    if(compare && count<compare)
        return uint64_t(count)+reserve+guard<=compare?1:0;
    return count>=compare+guard?2:0;
}
inline bool ready(const Frame &f,uint32_t now,uint32_t count,uint32_t period) {
    if(f.sector<0)return uint32_t(now-f.changedUs)>=GUARD_US;
    return uint32_t(now-f.changedUs)>=PRELOAD_SETTLE_US &&
        region(count,f.compare,period,ticksForUs(period,CONVERSION_US));
}
inline bool accept(const Frame &a,const Frame &b,uint32_t start,uint32_t end,
                   uint32_t elapsedUs,uint32_t period) {
    if(a.epoch!=b.epoch || a.sector!=b.sector || a.compare!=b.compare || elapsedUs>=20)return false;
    if(a.sector<0)return true; // all six gate inputs off and unchanged
    if(end<start)return false;
    unsigned r=region(start,a.compare,period,ticksForUs(period,CONVERSION_US));
    return r && region(end,a.compare,period)==r;
}
}
