#pragma once
#include "battery_soc.h"

// One I2C transaction per service call. Triggered conversions freeze the pair
// of shunt/bus registers for coherent reading. A failed sensor invalidates SOC.
template<class Bus> struct Ina237Pair {
    Bus& bus;
    unsigned step=0;uint32_t due=0,cycle=0;
    bool initialized=false;
    uint8_t failedAddress=0;const char* error="initializing";
    uint16_t rawShunt[2]={},rawBus[2]={};
    float offset[2]={0,0},gain[2]={1,1};
    battery::Counter counter;
    static constexpr uint16_t ADC_SETTING=0x3B42; // bus+shunt single-shot, 1052us each, 16 averages
    explicit Ina237Pair(Bus& b):bus(b){}
    void fail(uint8_t a,const char* why,uint32_t now) {
        error=why;failedAddress=a;counter.invalidate();initialized=false;step=0;due=now+1000;
    }
    bool service(uint32_t now,bool idleDriveMode=true) {
        if(int32_t(now-due)<0)return false;
        due=now+2;uint16_t value=0;
        if(!initialized) {
            const unsigned sensor=step/3;const uint8_t a=uint8_t(0x40+sensor);
            bool ok=false;
            switch(step%3) {
            case 0:ok=bus.read16(a,0x3e,value) && value==0x5449;break;
            case 1:ok=bus.write16(a,0,0);break;
            case 2:ok=bus.read16(a,0,value) && value==0;break;
            }
            if(!ok){fail(a,"identity/config/I2C",now);return false;}
            if(++step==6){initialized=true;step=0;error="waiting for conversion";}
            return false;
        }
        if(step<2) {
            if(step==0)cycle=now;
            const uint8_t a=uint8_t(0x40+step);
            if(!bus.write16(a,1,ADC_SETTING)){fail(a,"trigger/I2C",now);return false;}
            if(++step==2)due=now+45;
            return false;
        }
        // Read config, ADC config, conversion-ready, then stable data.
        const unsigned sensor=(step-2)/5,part=(step-2)%5;
        const uint8_t a=uint8_t(0x40+sensor);
        const uint8_t regs[]={0,1,0x0b,4,5};
        if(!bus.read16(a,regs[part],value)){fail(a,"read/I2C",now);return false;}
        if((part==0 && value!=0) || (part==1 && value!=ADC_SETTING)) {
            fail(a,"sensor reset/config changed",now);return false;
        }
        if(part==2 && (!(value&2) || (value&0x200))) {
            fail(a,"conversion not ready/overflow",now);return false;
        }
        if(part==3)rawShunt[sensor]=value;
        if(part==4)rawBus[sensor]=value;
        if(++step<12)return false;
        battery::Reading r;
        r.drawA=(battery::amps(rawShunt[0])-offset[0])*gain[0];
        r.chargeA=(battery::amps(rawShunt[1])-offset[1])*gain[1];
        r.packV=battery::volts(rawBus[0])+r.drawA*battery::SHUNT_OHM;
        r.chargerV=battery::volts(rawBus[1])+r.chargeA*battery::SHUNT_OHM;
        r.at=now;r.valid=true;
        if(!battery::plausible(r)){fail(0,"measurement out of range",now);return false;}
        counter.sample(r,idleDriveMode);error="ok";failedAddress=0;step=0;due=cycle+100;
        return true;
    }
};
