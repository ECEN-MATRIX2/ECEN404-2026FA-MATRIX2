// Exercise the production startup/arming path without any host command.
#include <cassert>
#include <cstdio>
#include <initializer_list>
#include "drive_logic.h"
#include "throttle_mode.h"
#include "launch_support.h"
#include "current_feedback.h"
#include "current_regulator.h"
#include "speed_regulator.h"
#include "thermal_policy.h"
#include "comms_protocol.h"

struct Lock {Lock(){} ~Lock(){}};
namespace pin {constexpr int FAULT=7;}
static DriveLogic drive(cfg::HALL_TO_SECTOR);
static ThrottleMode throttle;
static LaunchSupport launch;
static CurrentEnvelope currentEnvelope;
static BusControlFilter controlBus;
static control::Temperature motorTemp{false,0,0},pcbTemp{true,10000,25};
static uint32_t nowMs,vmReadUs,controlBusUs,currentMeasuredUs;
static float vin,rawThrottle,currentCap,currentFiltered,phaseA,dutyPct,measuredMph;
static bool driverReady,preparing,currentCalibrated,charge,driverFault,initOk,calOk;
static unsigned prepared,calibrated,engaged;
static unsigned scenario=0;
static uint8_t rawHall;
uint32_t millis(){return nowMs;}
bool charging(){return charge;}
Fault motorFault(){return drive.fault;}
bool running(){return drive.running;}
uint32_t micros(){return nowMs*1000;}
int digitalRead(int){return driverFault;}
void say(const char*,...){} // No RTT consumer or GUI.
void killHardware(){driverReady=preparing=false;drive.stop();dutyPct=0;}
void disableDriver(){killHardware();}
void coast(){drive.stop();dutyPct=0;}
void stop(){throttle.stop();disableDriver();}
void captureFault(){}
void trip(Fault f){drive.trip(f);stop();}
void sampleThrottle(){throttle.sample(rawThrottle,nowMs);}
float readVin(){vmReadUs=micros();return vin;}
bool initDriver(){++prepared;preparing=initOk;return initOk;}
bool calibrateCurrentZero(){++calibrated;currentCalibrated=calOk;return calOk;}
void tryEngage(uint32_t){++engaged;drive.arm();}
#include "boot_functions.generated.h"

static void boot(){
    ++scenario;
    drive=DriveLogic(cfg::HALL_TO_SECTOR);throttle={};launch={};currentEnvelope={};
    nowMs=vmReadUs=0;rawThrottle=.46f;vin=36;rawHall=6;
    driverReady=preparing=currentCalibrated=charge=driverFault=false;
    initOk=calOk=true;prepared=calibrated=engaged=0;dutyPct=measuredMph=0;
    pcbTemp={true,10000,25};
}
static void step(float v){
    nowMs+=10;rawThrottle=v;
    for(unsigned n=0;n<cfg::TICK_HZ/100;++n)drive.tick(rawHall,charge,driverFault,drive.ticks);
    sampleThrottle();serviceThrottle();
}
static void wait(unsigned ms,float v=.46f){for(unsigned n=0;n<ms/10;++n)step(v);}
static void ready(){
    if(stateCode()!=comms::Ready)fprintf(stderr,"scenario %u ms %u state %u raw %.3f filtered %.3f count %u tracking %u since %u requested %u armed %u lastEdge %u ticks %u\n",scenario,nowMs,unsigned(stateCode()),throttle.volts,throttle.qualificationVolts,throttle.recentCount,throttle.idleTracking,throttle.idleSince,throttle.requested,throttle.armed,drive.lastEdge,drive.ticks);
    assert(stateCode()==comms::Ready && driverReady && throttle.armed);
    assert(throttle.requested && currentCalibrated && !running() && !engaged && dutyPct==0);
}
int main(){
    boot();wait(1500);ready();assert(prepared==1 && calibrated==1);
    // New released range, including the .61-.63 V observed after flashing.
    for(float v:{.35f,.46f,.61f,.63f,.80f,1.00f}) {
        boot();wait(1500,v);ready();
        assert(!throttle.demand && throttle.target==0);
    }
    // The prior raw-sample idle timer never qualifies this released signal.
    boot();for(unsigned n=0;n<200;++n)step(n%10==4?.62f:n%10==7?.33f:.46f);
    ready();wait(2000);ready();
    // Sweep noise beyond the new engage boundary; two noisy samples per window
    // must not create demand or prevent automatic readiness at released input.
    for(unsigned offset=0;offset<5;++offset) {
        boot();
        for(unsigned n=0;n<200;++n)step((n+offset)%5<2?1.04f:.63f);
        ready();
    }
    for(float v:{1.001f,1.01f,1.02f,1.5f,2.34f,0.f,.2f,3.3f}) {
        boot();wait(3000,v);assert(!driverReady && !engaged && !prepared);
        wait(1200);ready();
    }
    boot();vin=0;wait(2000);assert(stateCode()==comms::WaitVm && !prepared);
    vin=36;wait(700);ready();
    boot();charge=true;wait(1500);assert(stateCode()==comms::Charge && !prepared);
    charge=false;wait(700);assert(!driverReady);wait(800);ready();
    boot();rawHall=7;wait(2000);assert(stateCode()==comms::WaitSensors && !prepared);
    rawHall=6;wait(1200);ready();
    boot();wait(1500);ready();stop();wait(2000);assert(stateCode()==comms::Stopped && !driverReady);
    boot();drive.trip(Fault::Driver);wait(2000);assert(stateCode()==comms::Faulted && !prepared);
    boot();throttle.fail(ThrottleMode::Watchdog);wait(2000);assert(stateCode()==comms::Faulted && !prepared);
    boot();vin=46;wait(2000);assert(stateCode()==comms::WaitVm && !prepared);
    boot();pcbTemp.valid=false;wait(2000);assert(stateCode()==comms::WaitSensors && !prepared);
    boot();initOk=false;wait(1500);assert(stateCode()==comms::Faulted && !driverReady && prepared==1);
    boot();calOk=false;wait(1500);assert(stateCode()==comms::Faulted && !driverReady && calibrated==1);
    boot();for(unsigned n=0;n<220;++n){rawHall=n%2?2:6;step(.46f);}
    assert(stateCode()==comms::WaitStill && !prepared);wait(1200);ready();
    // A real movement of the throttle is required after automatic readiness.
    boot();wait(1500);ready();step(.62f);step(.46f);assert(!engaged);
    step(1.10f);step(1.10f);step(1.10f);assert(engaged==1 && running());
    // Missing samples cannot count as 500 ms of observed released throttle.
    boot();wait(300);nowMs+=1000;drive.ticks+=cfg::TICK_HZ;
    step(.46f);assert(!throttle.idleReady(nowMs));
    wait(540);ready();
    puts("PASS: actual startup routines auto-arm with no host; noisy idle, VM/charge order, held throttle, missing samples, Hall motion, stop and faults");
}
