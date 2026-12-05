#include <cassert>
#include <cstdio>
#include "comms_protocol.h"
#include "throttle_mode.h"
#include "tmc_policy.h"
#include "current_feedback.h"

namespace cfg {constexpr unsigned MAIN_TIMEOUT_TICKS=200;}
namespace reg {constexpr unsigned GCONF=0,GSTAT=1,SHORT_CONF=9,DRV_CONF=10;constexpr unsigned GCONF_VALUE=tmcPolicy::GCONF;}
namespace pin {constexpr unsigned FAULT=7;}
constexpr unsigned GPIO_PIN_5=32;
enum class Fault {None,Driver,DriverConfig};
struct Lock {Lock(){} ~Lock(){}};
struct {bool running=false;unsigned ticks=0;Fault fault=Fault::Driver;} drive;
struct {void idle(){}} launch;
struct {bool valid=false;} faultSnapshot;
struct {void reload(){}} IWatchdog;
static ThrottleMode throttle;
static CurrentEnvelope currentEnvelope;
static CurrentControlClock currentClock;
static unsigned heartbeat=0,now=600,elapsed=0,mode=0,writes=0,enables=0;
static bool remoteClearPermit=true,driverRecovering=false,preparing=false,driverReady=false;
static bool currentCalibrated=true,currentSampleValid=true,faultIrq=true,faultEdgeCaptured=true;
static bool driverEnabled=false,gates=false,still=true,validVm=true,sensors=true,charge=false;
static float vin=36,phaseA=1,currentFiltered=1,faultCurrentRequest=1;
static unsigned currentMeasuredUs=0,currentAccepted=0;
static int faultCurrentPhase=2,faultCurrentRaw=2000,faultCurrentZero=1800;
static unsigned driverClearFailure=0,driverInitFailure=2;
static uint32_t gstat=0,gconf=0,ioin=0,shortconf=0,drvconf=0;
static uint32_t regs[11]={};
struct BSRR {
    void operator=(uint32_t x){
        assert(!gates);
        if(x==GPIO_PIN_5){driverEnabled=true;++enables;}
        else {assert(x==(GPIO_PIN_5<<16));driverEnabled=false;}
    }
};
struct {BSRR BSRR;} gpio;
static auto *GPIOB=&gpio;
unsigned millis(){return now;}
unsigned micros(){return now*1000;}
bool running(){return drive.running;}
bool stationary(){return still;}
bool charging(){return charge;}
bool startVoltage(){return validVm;}
bool readySensors(){return sensors&&!charge;}
float readVin(){return validVm?36.0f:0.0f;}
void sampleThrottle(){throttle.sample(mode==10 && elapsed>=25?1.5f:.46f,now);}
void phasesOff(){gates=false;}
void killHardware(){phasesOff();driverEnabled=false;}
void stop(){drive.running=false;throttle.stop();driverReady=preparing=false;killHardware();}
void trip(Fault f){if(drive.fault==Fault::None)drive.fault=f;stop();}
bool digitalRead(unsigned){return mode==4;}
uint32_t tmcRead(unsigned address){
    assert(!gates);
    if(mode==1 && address==reg::GCONF)return 0xffffffffu;
    if(mode==7 && address==reg::SHORT_CONF)return 0;
    if(mode==8 && address==reg::DRV_CONF)return 0;
    return regs[address];
}
void tmcWrite(unsigned address,uint32_t value){
    assert(!gates);++writes;
    if(address==reg::GSTAT){
        assert(driverEnabled); // the new path clears the reset flag awake
        regs[address]&=~value;
        if(mode==2)regs[address]|=0x2000; // persistent W short
        if(mode==16)regs[address]|=4; // persistent thermal condition
        if(mode==17)regs[address]|=0x10; // new short-event evidence also refuses recovery
    }else regs[address]=value;
}
void snapshotDriver(){
    gconf=tmcRead(reg::GCONF);gstat=tmcRead(reg::GSTAT);
    shortconf=tmcRead(reg::SHORT_CONF);drvconf=tmcRead(reg::DRV_CONF);
    ioin=mode==5?0:0x10000000u;
    if(driverEnabled)ioin|=0x40;
    if(mode==3)ioin|=1;
}
static bool recoveryTick(bool);
void delay(unsigned n){
    assert(n==1 && !gates);++now;++elapsed;drive.ticks+=20;
    if(elapsed==25){
        if(mode==9)charge=true;
        if(mode==11)still=false;
        if(mode==12)validVm=false;
        if(mode==13)sensors=false;
        if(mode==14)driverRecovering=false;
        if(mode==15)drive.ticks+=cfg::MAIN_TIMEOUT_TICKS+1;
    }
    const bool recovering=recoveryTick(charge);
    if(!recovering)killHardware(); // normal fault/STOP path in fastTick
    assert(!gates);
}
#include "full_clear.generated.h"
static void setup(){
    heartbeat=now=drive.ticks=600;elapsed=mode=writes=enables=0;
    remoteClearPermit=true;driverRecovering=preparing=driverReady=false;
    currentCalibrated=currentSampleValid=faultIrq=faultEdgeCaptured=true;
    driverEnabled=gates=charge=false;still=validVm=sensors=true;
    drive.running=false;drive.fault=Fault::Driver;faultSnapshot.valid=true;
    driverClearFailure=0;driverInitFailure=2;
    for(auto &r:regs)r=0;
    regs[reg::GCONF]=4;regs[reg::GSTAT]=0x3009;
    regs[reg::SHORT_CONF]=0x10010606;regs[reg::DRV_CONF]=0x80004;
    throttle={};throttle.stop();for(unsigned t=0;t<=600;t+=10)throttle.sample(.46f,t);
}
int main(){
    setup();assert(fullClearRequest()==comms::Cleared);
    assert(drive.fault==Fault::None && !faultIrq && !faultEdgeCaptured);
    assert(!driverEnabled && !gates && !driverRecovering && !driverReady && !preparing);
    assert(!throttle.requested && !throttle.armed && !remoteClearPermit);
    assert(!currentCalibrated && !currentSampleValid && !faultSnapshot.valid);
    assert(enables==1 && elapsed==33 && regs[reg::GCONF]==1 && gstat==0);
    assert(regs[reg::SHORT_CONF]==tmcPolicy::RECOVERY_SHORT);
    assert(regs[reg::DRV_CONF]==tmcPolicy::RECOVERY_DRIVE);
    assert(fullClearRequest()==comms::Cleared);assert(enables==2); // explicit repeated press remains stopped
    for(unsigned failure=1;failure<=17;++failure){
        if(failure==6)continue;
        setup();mode=failure;
        assert(fullClearRequest()==comms::FaultPresent);
        assert(driverClearFailure && drive.fault!=Fault::None);
        assert(!driverEnabled && !gates && !driverRecovering && !driverReady);
        assert(!throttle.requested && !throttle.armed && !remoteClearPermit);
        assert(faultSnapshot.valid && faultEdgeCaptured && faultIrq);
        assert(enables<=1); // no automatic repeated recovery attempt
    }
    for(unsigned bits=0;bits<32;++bits){
        setup();drive.running=bits&1;still=bits&2;validVm=bits&4;sensors=bits&8;
        if(!(bits&16))throttle.sample(1.5f,600);
        const bool good=!drive.running&&still&&validVm&&sensors&&(bits&16);
        assert((fullClearRequest()==comms::Cleared)==good);
        if(!good)assert(writes==0 && enables==0);
    }
    setup();charge=true;assert(fullClearRequest()!=comms::Cleared);assert(writes==0 && enables==0);
    setup();driverRecovering=true;driverEnabled=true;drive.running=true;
    assert(recoveryTick(false));assert(!driverRecovering && !driverEnabled && !gates);
    puts("PASS: actual Full clear reinitializes only with zero gates, verifies awake status, leaves STOPPED, retains failed evidence, rejects changed conditions, and bounds recovery to one attempt");
}
