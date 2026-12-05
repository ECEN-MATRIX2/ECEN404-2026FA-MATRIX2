#pragma once
#include <math.h>
#include <stdint.h>

// Use each completed measurement once. No integration on stale/replayed data.
struct CurrentControlClock {
    uint32_t used=0,previousUs=0;
    bool active=false;
    void reset(uint32_t sample,uint32_t now){used=sample;previousUs=now;active=false;}
    bool next(uint32_t sample,uint32_t now,float &dt) {
        if(sample==used)return false;
        dt=active?fminf(float(uint32_t(now-previousUs))*1e-6f,.002f):.001f;
        used=sample;previousUs=now;active=true;
        return dt>0;
    }
};

// Hold the observed peak briefly so an isolated low reading cannot immediately
// drive duty upward. This changes the regulating feedback, not the 4 A trip.
struct CurrentEnvelope {
    float amps=0;
    void reset(){amps=0;}
    float update(float sample,float dt) {
        if(!isfinite(sample) || sample<0 || !isfinite(dt) || dt<0)return amps;
        // Immediate attack; 5 ms time constant for decay.
        const float alpha=fminf(dt/(.005f+dt),1.0f);
        amps=fmaxf(sample,amps+alpha*(sample-amps));
        return amps;
    }
};

// Operational foldback before the hard trip. A measured overshoot reduces
// duty immediately by <=3 percentage points; recovery retains the existing
// 20 percentage-points/s rise limit. No threshold or fault is suppressed.
inline float currentFoldback(float request,float peak,float previous,float regulated) {
    if(!isfinite(request)||!isfinite(peak)||!isfinite(previous)||!isfinite(regulated))return 0;
    if(request<=0)return 0;
    const float excess=peak-request-.15f;
    return excess>0?fmaxf(0,fminf(regulated,previous-fminf(3.0f,2.0f*excess))):regulated;
}
