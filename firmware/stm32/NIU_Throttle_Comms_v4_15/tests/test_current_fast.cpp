#include <cassert>
#include <cstdio>
#include <initializer_list>
#include "drive_logic.h"
#include "throttle_mode.h"
#include "launch_support.h"
#include "thermal_policy.h"
#include "current_regulator.h"
#include "current_feedback.h"
struct Lock {Lock(){} ~Lock(){}};
static DriveLogic drive(cfg::HALL_TO_SECTOR);
static ThrottleMode throttle;
static LaunchSupport launch;
static CurrentControlClock currentClock;
static CurrentEnvelope currentEnvelope;
static bool currentSampleValid=true,currentCalibrated=true;
static uint32_t nowUs=100000,currentSampleMs=100,currentAccepted=1;
static uint32_t pwmPeriod=1000,currentFoldbacks=0,currentControlUpdates=0;
static float phaseA=0,currentFiltered=0,setpointAmps=0,dutyPct=0;
static control::Temperature motorTemp{false,NAN,NAN},pcbTemp{true,10000,25};
uint32_t micros(){return nowUs;}
uint32_t millis(){return nowUs/1000;}
bool running(){return drive.running;}
void trip(Fault f){drive.trip(f);}
void coast(){drive.stop();dutyPct=setpointAmps=0;currentEnvelope.reset();}
#include "current_functions.generated.h"
static void start(){
    drive=DriveLogic(cfg::HALL_TO_SECTOR);drive.running=true;
    nowUs=100000;currentSampleMs=100;currentAccepted=1;
    currentClock={};currentEnvelope={};launch={};throttle={};
    currentSampleValid=currentCalibrated=true;
    currentControlUpdates=currentFoldbacks=0;dutyPct=90;
    setpointAmps=throttle.target=1.8f;
}
int main(){
    start();dutyPct=95;phaseA=currentFiltered=currentEnvelope.amps=1.8f;
    serviceCurrentControl();assert(dutyPct==90 && drive.duty==900);
    start();phaseA=2.8f;currentFiltered=.9f;currentEnvelope.amps=2.8f;
    serviceCurrentControl();assert(currentControlUpdates==1 && currentFoldbacks==1);
    assert(dutyPct<89 && dutyPct>=87); // responds now, not in another 10 ms
    float saved=dutyPct;for(unsigned n=0;n<100;++n)serviceCurrentControl();
    assert(dutyPct==saved && currentControlUpdates==1); // one update per sample
    ++currentAccepted;nowUs+=1000;currentSampleMs=101;serviceCurrentControl();
    assert(currentControlUpdates==2);
    nowUs+=20000;serviceCurrentControl();assert(!drive.running && drive.fault==Fault::CurrentSensor);
    start();drive.running=false;serviceCurrentControl();assert(currentControlUpdates==0);
    start();currentSampleValid=false;serviceCurrentControl();assert(!drive.running);
    start();throttle.target=3;setpointAmps=dutyPct=phaseA=currentFiltered=0;
    for(unsigned n=0;n<500;++n){nowUs+=1000;currentSampleMs=millis();++currentAccepted;serviceCurrentControl();}
    assert(setpointAmps>.99f && setpointAmps<1.01f); // same physical 2 A/s slew
    assert(dutyPct<=10.01f && drive.running);
    CurrentControlClock clock;float dt;clock.reset(UINT32_MAX-1,UINT32_MAX-500);
    assert(clock.next(UINT32_MAX,UINT32_MAX-100,dt));
    assert(clock.next(0,899,dt) && fabsf(dt-.001f)<1e-6f);
    assert(!clock.next(0,900,dt));
    CurrentEnvelope envelope;assert(envelope.update(3,.001f)==3);
    assert(envelope.update(0,.001f)>2.4f); // no immediate return to rising duty
    assert(currentFoldback(2,2.1f,50,50)==50);
    assert(currentFoldback(2,3.9f,50,50)==47);
    assert(currentFoldback(0,0,50,50)==0);
    assert(currentFoldback(2,NAN,50,50)==0);
    // Illustrative plants only; these do not establish this motor's stability.
    for(float gain:{.5f,1.f,2.f}) {
        float duty=0,amps=0;CurrentEnvelope e;
        for(unsigned n=0;n<20000;++n) {
            amps+=.1f*(fmaxf(0,gain*(duty-2))-amps);
            const float feedback=e.update(amps,.001f);
            const float regulated=currentDuty(1,feedback,.001f,95,duty);
            duty=currentFoldback(1,amps,duty,regulated);
            assert(amps<4 && duty>=0 && duty<=90);
        }
        assert(fabsf(amps-1)<.08f);
    }
    puts("PASS: actual fresh-sample control dispatch, immediate bounded foldback, unchanged request slew, stale-data stop, wrap, and illustrative loop response");
}
