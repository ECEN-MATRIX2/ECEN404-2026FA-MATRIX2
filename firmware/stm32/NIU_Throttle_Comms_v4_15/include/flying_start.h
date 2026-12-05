#pragma once
#include "speed_output.h"
#include "throttle_mode.h"

namespace flying {
// Effective line-to-line Ke from the slope of this motor's steady wheel-up
// applied voltage vs mechanical rad/s. See README for points and limitations.
constexpr float KE_V_PER_RAD_S=.69f;
constexpr float PHASE_V_PER_COUNT=(3.3f/4095.0f)*(23500.0f/1500.0f); // R23-R28
enum class Mode {Idle, WaitingHall, WaitingVoltage, WaitingThrottle, Standing, Matched};
inline const char* name(Mode mode) {
    switch(mode) {
    case Mode::WaitingHall:return "waiting_hall";
    case Mode::WaitingVoltage:return "waiting_voltage";
    case Mode::WaitingThrottle:return "waiting_throttle";
    case Mode::Standing:return "standing";
    case Mode::Matched:return "matched";
    default:return "idle";
    }
}
struct Decision {
    Mode mode=Mode::Idle;
    float matchPct=0,limitPct=0,pairV=-1;
    bool allowed() const {return mode==Mode::Standing || mode==Mode::Matched;}
};
inline Decision decide(const SpeedObserver &hall,uint32_t tick,float vm,float targetA,
                       float thermalScale,const int adc[3]) {
    Decision d{Mode::WaitingVoltage};
    if(!isfinite(vm) || vm<cfg::VM_MIN || vm>cfg::VM_MAX || !isfinite(targetA) ||
       !isfinite(thermalScale) || thermalScale<=0 || thermalScale>1 || targetA<=0)return d;
    d.limitPct=cfg::MAX_DUTY_PCT*fminf(targetA/ThrottleMode::MAX_CURRENT_A,1.0f)*thermalScale;
    int highest=0,lowest=4095;
    for(unsigned i=0;i<3;++i) {
        if(adc[i]<0 || adc[i]>=4087)return d;
        if(adc[i]>highest)highest=adc[i];
        if(adc[i]<lowest)lowest=adc[i];
    }
    if(!control::validHall(hall.previous)){d.mode=Mode::WaitingHall;return d;}
    const float spanV=(highest-lowest)*PHASE_V_PER_COUNT;
    if(uint32_t(tick-hall.lastChange)>=cfg::TICK_HZ) {
        if(spanV<.60f)d.mode=Mode::Standing;
        return d;
    }
    if(hall.forwardIntervals<6 || hall.count!=6 || !hall.sum ||
       uint32_t(tick-hall.lastEdge)>hall.sum/3u) {
        d.mode=Mode::WaitingHall;return d;
    }
    // Six Hall intervals span one electrical revolution. Use the raw period,
    // independent of tire diameter and of the dashboard speed filter.
    const float omega=6.2831853f*cfg::TICK_HZ/(float(hall.sum)*cfg::POLE_PAIRS);
    const float predictedV=KE_V_PER_RAD_S*omega;
    d.matchPct=100.0f*predictedV/vm;
    const int sector=control::torqueSector(hall.previous,cfg::HALL_TO_SECTOR,cfg::REVERSE);
    constexpr unsigned high[6]={0,0,1,1,2,2},low[6]={1,2,2,0,0,1};
    if(sector<0 || sector>=6)return d;
    const float pairV=(adc[high[sector]]-adc[low[sector]])*PHASE_V_PER_COUNT;
    d.pairV=pairV;
    // A low phase can clip near ground. Require the correct phase polarity,
    // nearly the full measured span and independent agreement with Hall speed.
    if(pairV<.35f || spanV-pairV>.40f || fabsf(predictedV-pairV)>1.0f+.05f*predictedV)return d;
    if(fmaxf(d.matchPct,100.0f*pairV/vm)>d.limitPct) {
        d.mode=Mode::WaitingThrottle;return d;
    }
    d.mode=Mode::Matched;return d;
}
}
