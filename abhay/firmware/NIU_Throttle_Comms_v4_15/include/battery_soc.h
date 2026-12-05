#pragma once
#include <stdint.h>
#include <math.h>

// INA237 raw registers, ADCRANGE=0, two 5 milliohm shunts.
namespace battery {
constexpr float SHUNT_OHM=.005f;
constexpr float DEFAULT_CAPACITY_AH=7.6f; // Editable nominal capacity; verify pack label.
inline float roughRestedPercent(float packV);
inline float amps(uint16_t raw) {return float(int16_t(raw))*.001f;}
inline float volts(uint16_t raw) {return float(raw)*.003125f;}
struct Reading {
    float drawA=0,chargeA=0,packV=0,chargerV=0;
    uint32_t at=0;
    bool valid=false;
};
inline bool plausible(const Reading& r) {
    return isfinite(r.packV) && r.packV>=10 && r.packV<=60 &&
        isfinite(r.chargerV) && r.chargerV>=0 && r.chargerV<=60 &&
        isfinite(r.drawA) && fabsf(r.drawA)<30 &&
        isfinite(r.chargeA) && fabsf(r.chargeA)<30;
}
struct Counter {
    Reading last;
    bool seeded=false,continuous=true,havePrevious=false,voltageSeed=false;
    float capacityAh=0,percent=0,previousNetA=0;
    double netAh=0,remainingAh=0;
    uint32_t previousAt=0;
    bool confirmStartup=false,watchingVoltage=false;
    uint32_t stableSince=0;
    float windowLow=0,windowHigh=0,filteredV=0;
    bool fresh(uint32_t now) const {return last.valid && uint32_t(now-last.at)<=500;}
    // A missed interval lowers confidence, but must not require a manual restart.
    // Freshness still prevents sending stale measurements as live telemetry.
    bool valid(uint32_t now) const {return seeded && fresh(now);}
    void invalidate() {last.valid=false;havePrevious=false;watchingVoltage=false;if(seeded)continuous=false;}
    bool seed(float capacity,float soc,bool fromVoltage=false) {
        if(!isfinite(capacity)||capacity<1||capacity>100||!isfinite(soc)||soc<0||soc>100)return false;
        capacityAh=capacity;percent=soc;remainingAh=double(capacity)*soc/100;netAh=0;seeded=true;continuous=true;
        havePrevious=false;voltageSeed=fromVoltage;confirmStartup=fromVoltage;
        watchingVoltage=false;return true;
    }
    void reconcileVoltage(const Reading& r,uint32_t dt,bool idleDriveMode) {
        // Only automatically voltage-initialized estimates use the pack curve.
        // Both shunts must be quiet individually, even if their net is zero.
        if(!voltageSeed || !idleDriveMode || fabsf(r.drawA)>.15f ||
           fabsf(r.chargeA)>.05f || !isfinite(roughRestedPercent(r.packV))) {
            watchingVoltage=false;return;
        }
        if(!watchingVoltage || !dt || dt>500 ||
           fmaxf(windowHigh,r.packV)-fminf(windowLow,r.packV)>.10f) {
            watchingVoltage=true;stableSince=r.at;
            windowLow=windowHigh=filteredV=r.packV;return;
        }
        windowLow=fminf(windowLow,r.packV);windowHigh=fmaxf(windowHigh,r.packV);
        filteredV+=(r.packV-filteredV)*float(dt)/(500.f+dt);
        const uint32_t stableMs=r.at-stableSince;
        const float expected=roughRestedPercent(filteredV);
        if(confirmStartup && stableMs>=600) {
            // Replace the provisional startup estimate once consistent idle
            // readings are available. Preserve measured netAh throughout.
            remainingAh=double(capacityAh)*expected/100;
            confirmStartup=false;
        } else if(!confirmStartup && stableMs>=10000) {
            // Gentle subsequent correction, bounded at 0.02 percentage points/s.
            const double estimated=remainingAh*100/capacityAh;
            const double limit=.00002*dt;
            const double delta=fmax(-limit,fmin(limit,(expected-estimated)*dt/(120000.+dt)));
            remainingAh+=delta*capacityAh/100.;
        }
        percent=float(100*remainingAh/capacityAh);
    }
    void sample(Reading r,bool idleDriveMode=true) {
        if(!r.valid || !plausible(r)) {invalidate();return;}
        // One initial estimate on the first healthy pack sample, in any mode.
        // Continue counting through drive/charge and check voltage again at idle.
        if(!seeded) {
            const float initial=roughRestedPercent(r.packV);
            if(isfinite(initial))seed(DEFAULT_CAPACITY_AH,initial,true);
        }
        const float net=r.chargeA-r.drawA;
        if(havePrevious) {
            const uint32_t elapsed=uint32_t(r.at-previousAt);
            if(elapsed>500) {if(seeded)continuous=false;}
            else if(elapsed) {
                const double ah=(double(net)+previousNetA)*.5*elapsed/3600000.0;
                netAh+=ah;
                if(seeded) {
                    remainingAh=fmax(0,fmin(double(capacityAh),remainingAh+ah));
                    percent=float(100*remainingAh/capacityAh);
                }
            }
        }
        if(seeded)reconcileVoltage(r,havePrevious?uint32_t(r.at-previousAt):0,idleDriveMode);
        previousAt=r.at;previousNetA=net;havePrevious=true;last=r;
    }
};
// Automatic startup estimate for the known 13-series Li-ion pack.
// Generic rested-cell curve, not a characterization of this NIU battery.
// Booting under load or while charging can bias this starting estimate.
inline float roughRestedPercent(float packV) {
    const float v[]={3.00f,3.40f,3.50f,3.60f,3.70f,3.75f,3.80f,3.90f,4.00f,4.10f,4.20f};
    const float p[]={0,5,10,20,35,45,55,70,82,92,100};
    const float cell=packV/13;
    if(!isfinite(cell)||cell<3.0f||cell>4.2f)return NAN;
    for(unsigned i=1;i<11;++i)if(cell<=v[i])return p[i-1]+(p[i]-p[i-1])*(cell-v[i-1])/(v[i]-v[i-1]);
    return 100;
}
}
