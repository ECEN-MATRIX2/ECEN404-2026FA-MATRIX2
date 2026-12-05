#include <cassert>
#include <cstdio>
#include "flying_start.h"
#include "drive_logic.h"
#include "thermal_policy.h"
#include "current_sampling.h"
#include "current_regulator.h"
#include "current_feedback.h"
#include "launch_support.h"

// Run the production throttle/coast/engage/current routines with a simulated
// Hall wheel, ADC inputs, timer and fault/charge pins. No device access.
struct Lock {Lock(){} ~Lock(){}};
namespace pin {constexpr int FAULT=7;}
constexpr int PA2=0,PA1=1,PA0=2;
static DriveLogic drive(cfg::HALL_TO_SECTOR);
static SpeedObserver speedObserver;
static ThrottleMode throttle;
static LaunchSupport launch;
static CurrentControlClock currentClock;
static CurrentEnvelope currentEnvelope;
static flying::Decision rollOn;
static control::Temperature motorTemp{false,0,0},pcbTemp{true,10000,25};
static bool driverReady,faultIrq,charge,driverFault,currentCalibrated,currentSampleValid;
static uint32_t nowUs,currentSampleMs,vmReadUs,pwmEpoch,heartbeat,matchedStarts;
static uint32_t currentAccepted,currentControlUpdates,currentFoldbacks,pwmPeriod=1000;
static float dutyPct,setpointAmps,integral,vin,phaseA,currentFiltered;
static uint8_t rawHall;
static int phaseAdc[3],reads,interruptOnRead;
static sampling::Frame frame;
static uint32_t micros(){return nowUs;}
static uint32_t millis(){return nowUs/1000;}
static uint8_t readHall(){return rawHall;}
static int digitalRead(int){return driverFault;}
static bool charging(){return charge;}
static bool running(){return drive.running;}
static Fault motorFault(){return drive.fault;}
static sampling::Frame samplingFrame(){return frame;}
static void phasesOff(){frame={++pwmEpoch,nowUs,0,-1};}
static void killHardware(){phasesOff();}
static void trip(Fault fault){drive.trip(fault);killHardware();}
static int readADC(int pinIndex){
    if(++reads==4){
        if(interruptOnRead==1)faultIrq=true;
        if(interruptOnRead==2)charge=true;
        if(interruptOnRead==3)++pwmEpoch;
        if(interruptOnRead==4)speedObserver.observe(2,++drive.ticks);
    }
    return phaseAdc[pinIndex];
}
static void disableDriver(){drive.stop();driverReady=false;killHardware();}
static void stop(){throttle.stop();disableDriver();}
static void captureFault(){}
static bool startVoltage(){return vin>=cfg::VM_START_MIN && vin<=cfg::VM_START_MAX;}
static void prepareAtIdle(){}
#include "engage_functions.generated.h"
#include "current_functions.generated.h"

constexpr uint8_t sequence[6]={6,2,3,1,5,4};
static void wheel(unsigned ticksPerSector,int endSector=0,bool reverse=false){
    speedObserver={};
    for(unsigned n=0;n<=12;++n){
        int sector=(endSector+(reverse?-int(n):int(n))+12)%6;
        speedObserver.observe(sequence[sector],drive.ticks-(12-n)*ticksPerSector);
    }
    rawHall=drive.hall.stable=speedObserver.previous;
    const unsigned high[]={0,0,1,1,2,2},low[]={1,2,2,0,0,1};
    const int counts=int(.69f*6.2831853f*cfg::TICK_HZ/(6*ticksPerSector*cfg::POLE_PAIRS)/flying::PHASE_V_PER_COUNT);
    for(auto &v:phaseAdc)v=counts/2;
    phaseAdc[high[endSector]]=counts;phaseAdc[low[endSector]]=0;
}
static void setup(float amps=3) {
    nowUs=5000000;drive=DriveLogic(cfg::HALL_TO_SECTOR);drive.ticks=100000;
    throttle={};throttle.armed=throttle.valid=throttle.haveSample=throttle.demand=true;
    throttle.sampledMs=millis();throttle.target=amps;
    driverReady=currentCalibrated=currentSampleValid=true;charge=driverFault=faultIrq=false;
    vmReadUs=nowUs;currentSampleMs=millis();currentAccepted=7;vin=36;pcbTemp.c=25;
    frame={0,nowUs-5000,0,-1};pwmEpoch=reads=interruptOnRead=matchedStarts=0;
    dutyPct=setpointAmps=integral=phaseA=currentFiltered=0;
    launch={};rollOn={};currentClock={};currentEnvelope={};wheel(50);
}
static void stillFloating(){assert(!drive.running && drive.duty==0 && matchedStarts==0 && frame.sector<0);}
int main(){
    for(int s=0;s<6;++s){
        setup();wheel(50,s);serviceThrottle();
        assert(rollOn.mode==flying::Mode::Matched && matchedStarts==1 && drive.running && !launch.active);
        assert(drive.duty==535 && setpointAmps==0 && throttle.reference==0);
        serviceCurrentControl();assert(drive.duty==535 && setpointAmps==0);
        ++currentAccepted;nowUs+=1000;currentSampleMs=millis();serviceCurrentControl();
        assert(setpointAmps>0 && setpointAmps<.003 && drive.duty>=535 && drive.duty<=536);
        serviceThrottle();assert(matchedStarts==1);
        throttle.sample(.46f,millis());serviceThrottle();
        assert(!drive.running && drive.duty==0 && dutyPct==0 && frame.sector<0);
    }
    setup(1.5f);serviceThrottle();stillFloating();
    assert(rollOn.mode==flying::Mode::WaitingThrottle && rollOn.limitPct==45);
    wheel(65);serviceThrottle();assert(drive.running && matchedStarts==1 && drive.duty<450);
    setup();vin=32;serviceThrottle();assert(drive.duty==602);
    setup();wheel(26);serviceThrottle();stillFloating();assert(rollOn.matchPct>90);
    setup();pcbTemp.c=75;serviceThrottle();stillFloating();
    setup();wheel(50,0,true);serviceThrottle();stillFloating();
    setup();speedObserver.observe(4,++drive.ticks);rawHall=drive.hall.stable=4;
    serviceThrottle();stillFloating();assert(rollOn.mode==flying::Mode::WaitingHall);
    setup();drive.ticks+=110;serviceThrottle();stillFloating();
    setup();phaseAdc[0]=4087;serviceThrottle();stillFloating();
    setup();phaseAdc[0]=80;serviceThrottle();stillFloating();
    setup();phaseAdc[1]=phaseAdc[0];serviceThrottle();stillFloating();
    setup();rawHall=7;serviceThrottle();stillFloating();
    setup();vin=NAN;serviceThrottle();stillFloating();
    setup();vin=46;serviceThrottle();stillFloating();
    setup();vmReadUs-=5000;serviceThrottle();stillFloating();
    setup();currentSampleMs-=25;serviceThrottle();stillFloating();
    setup();driverFault=true;serviceThrottle();stillFloating();
    setup();frame.changedUs=nowUs-100;serviceThrottle();stillFloating();
    for(int change=1;change<=4;++change){setup();interruptOnRead=change;serviceThrottle();stillFloating();}
    setup();drive.ticks+=cfg::TICK_HZ;serviceThrottle();stillFloating(); // moving voltage despite Hall silence
    for(auto &v:phaseAdc)v=0;
    throttle.target=.10f;serviceThrottle();stillFloating();assert(rollOn.mode==flying::Mode::WaitingThrottle);
    throttle.target=3;phaseA=3.4f;serviceThrottle();stillFloating();
    phaseA=0;serviceThrottle();assert(drive.running && drive.duty==50 && launch.active && matchedStarts==0);
    phaseA=1.5f;++currentAccepted;nowUs+=1000;currentSampleMs=millis();serviceCurrentControl();
    assert(drive.duty<50); // immediate foldback, no persistent five-percent floor
    throttle.sample(.46f,millis());serviceThrottle();assert(!drive.running && drive.duty==0);
    setup();drive.ticks=25;drive.chargeReleased=drive.ticks-2*cfg::TICK_HZ;
    wheel(50);serviceThrottle(); // continuous coast observer crosses tick wrap
    assert(drive.running && rollOn.mode==flying::Mode::Matched);
    puts("PASS: rolling duty match in all sectors; current ramp handoff; throttle, VM and thermal ceilings; stationary launch; reverse, stale, invalid and concurrent inputs float");
}
