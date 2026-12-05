#include <cassert>
#include <cstdio>
#include "comms_protocol.h"
#include "throttle_mode.h"
#include "tmc_policy.h"

namespace reg {constexpr uint8_t GCONF=0,GSTAT=1;constexpr uint32_t GCONF_VALUE=tmcPolicy::GCONF,BAD_STATUS=tmcPolicy::FATAL_STATUS;}
namespace pin {constexpr unsigned FAULT=7;}
enum class Fault {None,Driver,DriverConfig};
struct Lock {Lock(){} ~Lock(){}};
struct {Fault fault=Fault::Driver;} drive;
struct {void idle(){}} launch;
struct {bool valid=true;} faultSnapshot;
static ThrottleMode throttle;
static bool faultIrq=true,faultEdgeCaptured=true,run=false,still=true,vm=true,sensors=true;
static bool driverEnable=false,gateInputs=false,forcedPin=false;
static int faultCurrentPhase=-1,faultCurrentRaw=-1,faultCurrentZero=-1;
static float faultCurrentRequest=0;
static uint8_t driverInitFailure=3,driverClearFailure=0;
static uint32_t gstat=0,gconf=0,ioin=0,regsGconf=4,regsGstat=0x3000;
static unsigned mode=0,writes=0,kills=0;
static uint32_t now=600;
uint32_t millis(){return now;}
bool running(){return run;}
bool stationary(){return still;}
bool startVoltage(){return vm;}
bool readySensors(){return sensors;}
void killHardware(){driverEnable=gateInputs=false;++kills;}
void disableDriver(){throttle.stop();run=false;killHardware();}
void trip(Fault f){if(drive.fault==Fault::None)drive.fault=f;disableDriver();}
void delay(unsigned){assert(!driverEnable && !gateInputs);}
void delayMicroseconds(unsigned){assert(!driverEnable && !gateInputs);}
void tmcWrite(uint8_t address,uint32_t value){
    assert(!driverEnable && !gateInputs);++writes;
    if(address==reg::GCONF){assert(value==1);regsGconf=value;if(mode!=2)regsGstat&=1;}
    else {assert(address==reg::GSTAT);if(mode!=2)regsGstat&=~(value&~1u);}
}
uint32_t tmcRead(uint8_t address){assert(!driverEnable && !gateInputs);return address==reg::GCONF?(mode==1?0:regsGconf):regsGstat;}
void snapshotDriver(){gconf=tmcRead(reg::GCONF);gstat=tmcRead(reg::GSTAT);ioin=mode==5?0:0x10000000u;if(mode==3)ioin|=1;}
bool digitalRead(unsigned){return forcedPin;}
#include "recovery_functions.generated.h"
static void setup(){
    now=600;mode=writes=kills=0;driverEnable=gateInputs=forcedPin=false;
    regsGconf=4;regsGstat=0x3000;gconf=gstat=ioin=0;
    drive.fault=Fault::Driver;faultIrq=faultEdgeCaptured=true;driverClearFailure=0;
    run=false;still=vm=sensors=true;faultSnapshot.valid=true;
    throttle={};throttle.stop();for(unsigned t=0;t<=600;t+=10)throttle.sample(.46f,t);
}
int main(){
    setup();assert(clearFaultRequest()==comms::Cleared);
    assert(drive.fault==Fault::None && !faultIrq && !faultEdgeCaptured);
    assert(!throttle.requested && !throttle.armed && !driverEnable && !gateInputs);
    assert(regsGconf==1 && gstat==0 && writes==2);
    setup();regsGstat=1;assert(clearFaultRequest()==comms::Cleared);assert(gstat==1); // reset bit needs later enable
    for(unsigned failure=1;failure<=5;++failure){
        setup();mode=failure;forcedPin=failure==4;
        assert(clearFaultRequest()==comms::FaultPresent);
        assert(driverClearFailure==failure && drive.fault!=Fault::None);
        assert(faultSnapshot.valid && faultEdgeCaptured && faultIrq); // retain original fault evidence
        assert(!throttle.requested && !throttle.armed && !driverEnable && !gateInputs);
    }
    for(unsigned bits=0;bits<32;++bits){
        setup();run=bits&1;still=bits&2;vm=bits&4;sensors=bits&8;
        if(!(bits&16))throttle.sample(1.5f,600);
        const bool good=!run&&still&&vm&&sensors&&(bits&16);
        auto result=clearFaultRequest();assert((result==comms::Cleared)==good);
        if(!good)assert(writes==0); // unsafe prerequisite must not touch driver registers
    }
    puts("PASS: actual driver Clear uses disabled gates, verifies readback/status/pins, retains faults on failure, and never enables torque");
}
