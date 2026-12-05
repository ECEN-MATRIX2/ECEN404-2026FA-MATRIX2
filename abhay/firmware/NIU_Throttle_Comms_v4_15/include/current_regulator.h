#pragma once
#include <math.h>
#include "config.h"

// Limit only positive duty changes from rest. Never delay a reduction or stop.
// A 2 ms maximum integration step prevents catch-up after missed samples.
inline float startupSlew(float previous,float next,float dt,bool stationaryLaunch) {
    if(!isfinite(previous)||!isfinite(next)||!isfinite(dt)||dt<=0||previous<0||next<=0)return 0;
    if(!stationaryLaunch || next<=previous || previous>=4.0f)return next;
    return fminf(next,previous+6.0f*fminf(dt,.002f));
}
// Bench six-step current-magnitude regulation, not calibrated FOC/q-axis torque.
// Incremental integral controller: no speed target and no speed-based chopping.
inline float currentDuty(float requestA,float measuredA,float dt,float cap,float previous) {
    if(!isfinite(requestA) || !isfinite(measuredA) || !isfinite(dt) ||
       !isfinite(cap) || !isfinite(previous) || requestA<=0 || measuredA<0 || dt<=0)return 0;
    dt=fminf(dt,.02f);cap=fmaxf(0,fminf(cap,cfg::MAX_DUTY_PCT));
    float error=fminf(requestA,3.0f)-measuredA;
    // Small measurement ripple holds duty rather than turning the bridge off.
    if(fabsf(error)<=.04f)error=0;
    const float change=fmaxf(-80.0f*dt,fminf(20.0f*dt,20.0f*error*dt));
    // The bounded output IS the integrator: no hidden windup at either rail.
    return fmaxf(0,fminf(cap,previous+change));
}
