#include <Arduino.h>
#include <HardwareTimer.h>
#include <IWatchdog.h>
#include <stdio.h>
#include <string.h>
#include <stdarg.h>
#include "drive_logic.h"
#include "lab_rtt.h"
#include "speed_output.h"
#include "thermal_policy.h"
#include "current_calibration.h"
#include "speed_regulator.h"
#include "telemetry.h"
#include "battery_soc.h"
#include "ina237_pair.h"
#include "soft_i2c.h"
#include "throttle_mode.h"
#include "current_regulator.h"
#include "current_sampling.h"
#include "current_feedback.h"
#include "tmc_policy.h"
#include "launch_support.h"
#include "flying_start.h"
#include "comms_protocol.h"
#include "fault_recorder.h"
#if !defined(HAL_UART_MODULE_ENABLED) || defined(HAL_UART_MODULE_ONLY)
#error "Full STM32 UART HAL configuration required; incomplete HardwareSerial layout."
#endif
static_assert(cfg::CURRENT_LIMIT_A==ThrottleMode::MAX_CURRENT_A,"Current request must match bench limit");
static_assert(!cfg::USE_MOTOR_TEMPERATURE,"PC4/J1.2 is charge mode; motor temperature is unavailable");

namespace pin {
constexpr uint32_t MISO=PB3,MOSI=PB4,SCK=PC10,NCS=PC9,ENABLE=PB5;
constexpr uint32_t UH=PA10,VH=PA9,WH=PA8,UL=PB15,VL=PB14,WL=PB13;
constexpr uint32_t FAULT=PB7,LED=PB0,H1=PC8,H2=PC7,H3=PC6;
constexpr uint32_t MOTOR_TEMP=PC4,PCB_TEMP=PA3,VM=PC3,MODE=PC4;
constexpr uint32_t CURRENT[3]={PC2,PC1,PC0};
}
namespace reg {
constexpr uint8_t GCONF=0x00,GSTAT=0x01,IOIN=0x04,SHORT_CONF=0x09,DRV_CONF=0x0A;
constexpr uint32_t GCONF_VALUE=tmcPolicy::GCONF,BAD_STATUS=tmcPolicy::FATAL_STATUS;
constexpr uint32_t SHORT_DISABLE=tmcPolicy::DISABLE_MASK;
}
struct Lock {
    uint32_t saved;
    Lock():saved(__get_PRIMASK()) {__disable_irq();__DMB();}
    ~Lock(){__DMB();__set_PRIMASK(saved);}
};
static HardwareTimer pwm(TIM1),tickTimer(TIM2);
static DriveLogic drive(cfg::HALL_TO_SECTOR);
static SpeedObserver speedObserver;
static flying::Decision rollOn;
static uint32_t matchedStarts=0;
static ThrottleMode throttle;
static LaunchSupport launch;
static CurrentControlClock currentClock;
static CurrentEnvelope currentEnvelope;
static volatile uint32_t heartbeat=0;
static volatile bool faultIrq=false,preparing=false,driverReady=false;
static volatile bool driverRecovering=false;
static bool pwmReady=false,currentCalibrated=false,currentSampleValid=false,speedValid=false;
static_assert(cfg::PWM_HZ==20000,"Current sampling windows assume 50 us PWM");
static volatile uint32_t pwmEpoch=0,pwmChangedUs=0,pwmCompare=0;
static volatile int pwmSector=-1;
static uint32_t currentRejected=0,currentMissed=0,currentAccepted=0;
static uint32_t currentControlUpdates=0,currentFoldbacks=0,currentMeasuredUs=0;
static int faultCurrentPhase=-1,faultCurrentRaw=-1,faultCurrentZero=-1;
static float faultCurrentRequest=0;
static uint32_t pwmPeriod=0,lastControlMs=0,lastSampleUs=0,lastThermalMs=0,lastLogMs=0,lastDriverMs=0;
static uint32_t gstat=0,ioin=0,gconf=0,shortconf=0,drvconf=0;
static unsigned vmAdc=0,motorAdc=0,pcbAdc=0;
static uint32_t vmReadUs=0,lastAdcPin=0xffffffffu,vmPreviousAdcPin=0xffffffffu;
static float vin=0,phaseA=0,currentFiltered=0,measuredMph=0,setpointAmps=0;
static float integral=0,dutyPct=0,currentCap=20,rawMph=0,cycleMph=0;
static uint32_t speedPeriod=0,speedCycleSum=0;
static unsigned speedCycleCount=0;
static BusControlFilter controlBus;
static uint32_t controlBusUs=0;
static int zeroCurrent[3]={},zeroMinimum[3]={},zeroMaximum[3]={};
static control::Temperature motorTemp{false,NAN,NAN},pcbTemp{false,NAN,NAN};
static HardwareSerial motorLink(uint32_t(PB10)); // USART3 single-pin half duplex
static comms::Requests commRequests;
static bool remoteClearPermit=false;
static uint32_t remoteClearMs=0;
static uint32_t remoteClearId=0;
struct SocPins {
    void sda(bool release){digitalWrite(PB11,release?HIGH:LOW);}
    void scl(bool release){digitalWrite(PA5,release?HIGH:LOW);}
    bool data(){return digitalRead(PB11);}
    bool clock(){return digitalRead(PA5);}
    uint32_t us(){return micros();}
    void delay(){delayMicroseconds(8);}
};
static SocPins socPins;
static SoftI2c<SocPins> socBus(socPins);
static Ina237Pair<SoftI2c<SocPins>> socMonitor(socBus);
static uint32_t driverSampleMs=0;
static uint8_t driverInitFailure=0;
static uint8_t driverClearFailure=0;
static volatile bool faultEdgeCaptured=false;
static volatile uint32_t faultEdgeMs=0,faultEdgeGstat=0,faultEdgeGstatAge=0;
static volatile uint16_t faultEdgeCompare=0;
static volatile uint8_t faultEdgeHall=0;
static volatile bool faultEdgeFromPin=false;
static volatile uint32_t edgeCnt=0,edgeCompare=0,edgePort=0;
static volatile int edgeSector=-1;
static uint32_t commSequence=0,lastCommMs=0,currentSampleMs=0;
static struct {bool valid=false;float vm=0,amps=0,duty=0;uint32_t ms=0;} faultSnapshot;
static diagnostic::Recorder faultRecorder;

// Nonblocking RTT console: loss of the PC cannot stall the motor control loop.
static char tx[4096];static unsigned txHead=0,txTail=0;
static void say(const char *fmt,...) {
    char s[2048];va_list a;va_start(a,fmt);int n=vsnprintf(s,sizeof(s),fmt,a);va_end(a);
    if(n<0 || unsigned(n)>=sizeof(s))return;
    if(unsigned(n)>(txTail+sizeof(tx)-txHead-1)%sizeof(tx))return;
    for(int i=0;i<n;++i) {tx[txHead]=s[i];txHead=(txHead+1)%sizeof(tx);}
}
static void serviceTx() {
    unsigned n=txHead>=txTail?txHead-txTail:sizeof(tx)-txTail;
    if(n>64)n=64;
    if(n)txTail=(txTail+labrtt::write(tx+txTail,n))%sizeof(tx);
}
static bool running() {Lock l;return drive.running;}
static Fault motorFault() {Lock l;return drive.fault;}
static bool charging() {return cfg::USE_CHARGE_INPUT && !(GPIOC->IDR&GPIO_PIN_4);}
static uint8_t readHall() {
    uint32_t b=GPIOC->IDR;return ((b>>8)&1u)|((b>>6)&2u)|((b>>4)&4u);
}
static void phasesOff();static void killHardware();
static void captureFault() {
    if(!faultSnapshot.valid)faultSnapshot={true,vin,phaseA,dutyPct,millis()};
}
static void trip(Fault f) {
    remoteClearPermit=false;
    captureFault();
    Lock l;drive.trip(f);preparing=driverReady=false;killHardware();
    faultRecorder.mark(micros());
    throttle.stop();dutyPct=setpointAmps=integral=0;
}
#include "adc.inc"
// Proven PWM, SPI and calibration routines retained without changing pins.
#include "hardware.inc"

static void coast() {
    Lock l;drive.stop();phasesOff();dutyPct=setpointAmps=integral=0;
    currentEnvelope.reset();
    rollOn={};
}
static void disableDriver() {
    coast();Lock l;preparing=driverReady=false;killHardware();currentSampleValid=false;
}
static void stop() {remoteClearPermit=false;launch.idle();throttle.stop();disableDriver();}
static void captureDriverEdge() {
    if(!faultEdgeCaptured) {
        edgeCnt=TIM1->CNT;edgePort=GPIOB->IDR;edgeSector=pwmSector;edgeCompare=pwmCompare;
        faultEdgeMs=millis();faultEdgeCompare=drive.duty;faultEdgeHall=readHall();
        faultEdgeGstat=gstat;faultEdgeGstatAge=faultEdgeMs-driverSampleMs;
        faultEdgeFromPin=true;faultEdgeCaptured=true;
    }
}
// Recovery may energize only the driver electronics, with every gate input LOW.
// Fault state is retained throughout; the normal drive path is never entered.
static bool recoveryTick(bool ch) {
    if(!driverRecovering)return false;
    phasesOff();
    if(ch || drive.running || drive.ticks-heartbeat>cfg::MAIN_TIMEOUT_TICKS) {
        driverRecovering=false;killHardware();
    }
    return true;
}
static void fastTick() {
    bool ch=charging();bool f=faultIrq || (GPIOB->IDR&GPIO_PIN_7);
    if(f && (driverReady || drive.running))captureDriverEdge();
    int sector=drive.tick(readHall(),ch,f,heartbeat);
    speedObserver.observe(drive.hall.stable,drive.ticks);
    if(recoveryTick(ch))return;
    if(ch || drive.ticks-heartbeat>cfg::MAIN_TIMEOUT_TICKS || drive.fault!=Fault::None) {
        if(drive.ticks-heartbeat>cfg::MAIN_TIMEOUT_TICKS && driverReady)drive.trip(Fault::LoopTimeout);
        preparing=driverReady=false;killHardware();phaseSector(-1,0);
        if(drive.fault!=Fault::None)faultRecorder.mark(micros());
        return;
    }
    if(!drive.running) {
        phaseSector(-1,0);
        if(!preparing && !driverReady)GPIOB->BSRR=GPIO_PIN_5<<16u;
        return;
    }
    phaseSector(sector,drive.duty);
}
static void faultISR() {
    if(driverReady || drive.running) {
        captureDriverEdge();
        faultIrq=true;drive.trip(Fault::Driver);preparing=driverReady=false;killHardware();
        faultRecorder.mark(micros());
    }
}
static void sampleCurrentAndBus() {
    vin=readVin();
    if(!driverReady) {currentSampleValid=false;return;}
    if(!isfinite(vin) || vin>cfg::VM_MAX || (running() && vin<cfg::VM_MIN)) {trip(Fault::BusVoltage);return;}
    float peak=0;
    for(unsigned p=0;p<3;++p) {
        int raw;
        if(!readQuietCurrent(p,raw))return; // retain last sample and its real age
        if(raw<8 || raw>4087) {trip(Fault::CurrentSensor);return;}
        float a=fabsf(raw-zeroCurrent[p])*cfg::ADC_VREF/4095.0f/(cfg::SHUNT_OHM*cfg::CURRENT_GAIN);
        peak=fmaxf(peak,a);
        if(a>=cfg::CURRENT_TRIP_A) {
            faultCurrentPhase=int(p);faultCurrentRaw=raw;faultCurrentZero=zeroCurrent[p];
            faultCurrentRequest=setpointAmps;phaseA=a;trip(Fault::Overcurrent);return;
        }
    }
    ++currentAccepted;
    phaseA=peak;currentFiltered+=.2f*(peak-currentFiltered);
    const uint32_t sampledUs=micros();
    currentEnvelope.update(peak,fminf(float(uint32_t(sampledUs-currentMeasuredUs))*1e-6f,.002f));
    currentMeasuredUs=sampledUs;
    currentSampleMs=millis();currentSampleValid=currentCalibrated;
    controlBus.update(vin,float(uint32_t(vmReadUs-controlBusUs))/1000000);controlBusUs=vmReadUs;
    if(peak>=cfg::CURRENT_TRIP_A)trip(Fault::Overcurrent);
}
static void sampleThrottle() {
    readADC(PA6); // discard after changing ADC mux
    float a=readADC(PA6),b=readADC(PA6),c=readADC(PA6);
    throttle.sample(median3(a,b,c)*cfg::ADC_VREF/4095.0f,millis());
}
static bool startVoltage() {return isfinite(vin) && vin>=cfg::VM_START_MIN && vin<=cfg::VM_START_MAX;}
static bool stationary() {Lock l;return drive.ticks-drive.lastEdge>=cfg::TICK_HZ;}
static bool readySensors() {
    Lock l;
    return cfg::HALL_MAP_CONFIRMED && cfg::SPEED_GEOMETRY_CONFIRMED &&
        control::validMap(cfg::HALL_TO_SECTOR) && control::validHall(drive.hall.stable) &&
        thermal::ready(motorTemp,pcbTemp,cfg::USE_MOTOR_TEMPERATURE) &&
        !charging() && drive.ticks-drive.chargeReleased>=cfg::TICK_HZ;
}
static void prepareAtIdle() {
    if(!throttle.canArm(millis()) || !startVoltage() || !readySensors() || !stationary())return;
    if(!initDriver() || !calibrateCurrentZero()) {
        if(motorFault()==Fault::None)trip(Fault::DriverConfig);
        disableDriver();return;
    }
    vin=readVin();sampleThrottle();
    if(!startVoltage() || charging() || !throttle.idleReady(millis())) {
        disableDriver();throttle.suspend();return;
    }
    // Publish readiness atomically against the charge and driver-fault IRQ paths.
    {Lock l;
        if(!preparing || drive.fault!=Fault::None || charging() || digitalRead(pin::FAULT)) {
            preparing=false;killHardware();throttle.suspend();return;
        }
        driverReady=throttle.authorize(millis());preparing=false;
    }
    controlBus.reset(vin);controlBusUs=vmReadUs;
    currentCap=20;currentFiltered=phaseA=0;
    currentEnvelope.reset();currentMeasuredUs=micros();
    say("READY: throttle controls motion. Idle coasts; USB is optional.\n");
}
static void tryEngage(uint32_t now) {
    // PWM stays inhibited while acquiring. Only fastTick writes active sectors.
    rollOn={flying::Mode::WaitingVoltage};
    const auto frame=samplingFrame();
    if(frame.sector>=0 || frame.compare || uint32_t(micros()-frame.changedUs)<2000 ||
       !currentCalibrated || !currentSampleValid || uint32_t(now-currentSampleMs)>=20 ||
       uint32_t(micros()-vmReadUs)>3000)return;
    SpeedObserver hall;uint32_t tick;
    {Lock l;hall=speedObserver;tick=drive.ticks;}
    if(readHall()!=hall.previous){rollOn.mode=flying::Mode::WaitingHall;return;}
    constexpr uint32_t phasePins[3]={PA2,PA1,PA0}; // U, V, W
    int adc[3];
    for(unsigned i=0;i<3;++i) {
        if(readADC(phasePins[i])<0)return; // settle after changing mux
        adc[i]=readADC(phasePins[i]);
    }
    const float derate=thermal::scale(motorTemp,pcbTemp,cfg::USE_MOTOR_TEMPERATURE);
    const auto decision=flying::decide(hall,tick,vin,throttle.target,derate,adc);
    Lock l;
    if(!driverReady || faultIrq || digitalRead(pin::FAULT) || charging() ||
       drive.fault!=Fault::None || drive.running || pwmEpoch!=frame.epoch ||
       !throttle.wantsDrive(millis()))return;
    if(readHall()!=hall.previous || speedObserver.lastChange!=hall.lastChange) {
        rollOn.mode=flying::Mode::WaitingHall;return;
    }
    rollOn=decision;
    if(!decision.allowed())return;
    // One initial command per engagement. Never clamp the running controller upward.
    float initialDuty=decision.matchPct;
    if(decision.mode==flying::Mode::Standing) {
        constexpr float benchLaunchPct=5.0f;
        if(decision.limitPct<benchLaunchPct){rollOn.mode=flying::Mode::WaitingThrottle;return;}
        if(!isfinite(phaseA) || phaseA<0 ||
           currentFoldback(throttle.target*derate,phaseA,0.0f,benchLaunchPct)<benchLaunchPct)return;
        initialDuty=benchLaunchPct;
    }
    heartbeat=drive.ticks;
    if(!drive.arm()) {driverReady=false;killHardware();throttle.suspend();return;}
    setpointAmps=throttle.reference=integral=0;
    dutyPct=initialDuty;
    drive.duty=uint16_t(dutyPct*pwmPeriod/100);
    currentClock.reset(currentAccepted,micros());
    const bool rolling=decision.mode==flying::Mode::Matched;
    if(rolling)++matchedStarts;
    launch.begin(now,drive.edges,rolling);
}
static void serviceThrottle() {
    const uint32_t now=millis();throttle.checkFresh(now);
    if(motorFault()!=Fault::None || throttle.inputFault!=ThrottleMode::None) {captureFault();stop();return;}
    if(charging()) {launch.idle();disableDriver();throttle.suspend();return;}
    if(!throttle.requested) {disableDriver();return;}
    if(!driverReady) {
        // A charge transition/VM interruption cancels the previous idle permission.
        if(throttle.armed)throttle.suspend();
        if(!startVoltage()) {throttle.forgetIdle();return;}
        prepareAtIdle();return;
    }
    if(vin<cfg::VM_MIN) {disableDriver();throttle.suspend();return;}
    if(!throttle.wantsDrive(now)) {launch.idle();coast();return;}
    if(!launch.allow(throttle.target)) {coast();return;}
    if(!running())tryEngage(now);
}
static void currentControl(float dt) {
    if(!currentSampleValid || !currentCalibrated || uint32_t(millis()-currentSampleMs)>=20 ||
       !isfinite(currentFiltered)) {trip(Fault::CurrentSensor);return;}
    uint32_t edges,noEdgeMs;{Lock l;edges=drive.edges;noEdgeMs=(drive.ticks-drive.lastEdge)/20;}
    if(launch.waitForMore(throttle.target,currentFiltered,millis(),edges,noEdgeMs)) {
        coast();return;
    }
    const float request=launch.request(throttle.target,millis(),edges);
    setpointAmps=fminf(request,setpointAmps+2.0f*control::clamp(dt,0,.05f));
    throttle.reference=setpointAmps;
    const float requested=setpointAmps*thermal::scale(motorTemp,pcbTemp,cfg::USE_MOTOR_TEMPERATURE);
    const float regulated=currentDuty(requested,currentEnvelope.amps,dt,cfg::MAX_DUTY_PCT,dutyPct);
    const float folded=currentFoldback(requested,phaseA,dutyPct,regulated);
    const float limited=startupSlew(dutyPct,folded,dt,launch.active && edges==launch.baseEdges);
    if(folded<regulated)++currentFoldbacks;
    dutyPct=limited;++currentControlUpdates;
    Lock l;if(drive.running)drive.duty=uint16_t(dutyPct*pwmPeriod/100);
}
static void serviceCurrentControl() {
    const uint32_t now=micros();
    if(!running()) {currentClock.reset(currentAccepted,now);return;}
    if(!currentSampleValid || uint32_t(millis()-currentSampleMs)>=20) {
        trip(Fault::CurrentSensor);return;
    }
    float dt;
    if(currentClock.next(currentAccepted,now,dt))currentControl(dt);
}
static const char *faultName() {
    switch(motorFault()) {
    case Fault::None:break;
    case Fault::Driver:return "Gate-driver fault";
    case Fault::HallInvalid:return "Invalid Hall code";
    case Fault::HallSequence:return "Hall sequence / reverse rotation";
    case Fault::Stall:return "Stall under applied drive";
    case Fault::LoopTimeout:return "Control loop stalled";
    case Fault::Overcurrent:return "Phase current >= 4 A";
    case Fault::CurrentSensor:return "Current sensor / calibration";
    case Fault::MotorSensor:return "Motor temperature sensor";
    case Fault::PcbSensor:return "PCB temperature sensor";
    case Fault::MotorHot:return "Motor overtemperature";
    case Fault::PcbHot:return "PCB >= 80 C";
    case Fault::BusVoltage:return "VM outside 30-45 V";
    case Fault::DriverConfig:return "Gate-driver configuration";
    default:return "Motor protection";
    }
    switch(throttle.inputFault) {
    case ThrottleMode::Signal:return "Throttle outside 0.20-3.10 V for 50 ms";
    case ThrottleMode::Stale:return "Throttle samples stale";
    case ThrottleMode::Watchdog:return "Watchdog reset - inspect before clearing";
    default:return "none";
    }
}
static comms::State stateCode() {
    if(motorFault()!=Fault::None || throttle.inputFault!=ThrottleMode::None)return comms::Faulted;
    if(charging())return comms::Charge;
    if(!throttle.requested)return comms::Stopped;
    if(launch.waiting)return comms::WaitTorque;
    if(!driverReady) {
        if(!startVoltage())return comms::WaitVm;
        if(!readySensors())return comms::WaitSensors;
        if(!stationary())return comms::WaitStill;
        return comms::WaitIdle;
    }
    if(dutyPct>0 && running())return comms::Driving;
    return measuredMph>.1f?comms::Coasting:comms::Ready;
}
static const char *stateName() {
    static const char* names[]={"WAIT_VM","WAIT_SENSORS","WAIT_STILL","WAIT_IDLE","READY",
        "DRIVING","COASTING","STOPPED","CHARGE","FAULT","WAIT_TORQUE"};
    return names[stateCode()];
}
static comms::Result clearFaultRequest() {
    const auto result=comms::resetCheck(running(),stationary(),throttle.idleReady(millis()),
                                       startVoltage(),readySensors());
    if(result!=comms::Cleared)return result;
    disableDriver();
    if(!clearDriverProtection()) {
        trip(driverClearFailure==2 || driverClearFailure==4?Fault::Driver:Fault::DriverConfig);
        return comms::FaultPresent;
    }
    if(!throttle.clear(millis()))return comms::NotIdle;
    {Lock l;drive.fault=Fault::None;faultIrq=false;}
    launch.idle();faultSnapshot={};faultEdgeCaptured=false;driverInitFailure=0;
    faultCurrentPhase=faultCurrentRaw=faultCurrentZero=-1;faultCurrentRequest=0;
    return comms::Cleared; // clear only; explicit Enable required afterwards
}
static bool recoveryConditions() {
    vin=readVin();sampleThrottle();
    return !running() && stationary() && throttle.idleReady(millis()) &&
        startVoltage() && readySensors();
}
static bool recoveryWait(unsigned duration,bool enabled) {
    for(unsigned i=0;i<duration;++i) {
        {Lock l;heartbeat=drive.ticks;}
        IWatchdog.reload();
        if((enabled && !driverRecovering) || !recoveryConditions())return false;
        delay(1); // IRQs continue to force all gate inputs low.
    }
    return true;
}
static comms::Result fullClearRequest() {
    remoteClearPermit=false; // cannot be followed by a stale remote Enable
    const auto check=comms::resetCheck(running(),stationary(),throttle.idleReady(millis()),
                                      startVoltage(),readySensors());
    if(check!=comms::Cleared)return check;
    stop();currentCalibrated=currentSampleValid=false;driverClearFailure=0;
    // A single explicit recovery attempt. No MCU reboot, automatic retry or torque.
    bool ok=recoveryWait(20,false);
    if(!ok)driverClearFailure=6;
    if(ok) {
        snapshotDriver();
        if((ioin>>24)!=0x10){driverClearFailure=5;ok=false;}
        else if(ioin&0x7fu){driverClearFailure=3;ok=false;}
    }
    if(ok) {
        tmcWrite(reg::GCONF,reg::GCONF_VALUE|1u);
        tmcWrite(reg::SHORT_CONF,tmcPolicy::RECOVERY_SHORT);
        tmcWrite(reg::DRV_CONF,tmcPolicy::RECOVERY_DRIVE);
        tmcWrite(reg::GCONF,reg::GCONF_VALUE);
        snapshotDriver();
        if(gconf!=reg::GCONF_VALUE){driverClearFailure=1;ok=false;}
        else if(shortconf!=tmcPolicy::RECOVERY_SHORT){driverClearFailure=7;ok=false;}
        else if(drvconf!=tmcPolicy::RECOVERY_DRIVE){driverClearFailure=8;ok=false;}
    }
    if(ok) {
        // Reset status requires DRV_EN HIGH. PWM remains inhibited throughout.
        {Lock l;
            phasesOff();heartbeat=drive.ticks;
            if(charging()){driverClearFailure=6;ok=false;}
            else {driverRecovering=true;GPIOB->BSRR=GPIO_PIN_5;}
        }
    }
    if(ok && !recoveryWait(10,true)){driverClearFailure=6;ok=false;}
    if(ok) {
        tmcWrite(reg::GSTAT,tmcPolicy::ALL_STATUS);
        if(!recoveryWait(3,true)){driverClearFailure=6;ok=false;}
    }
    if(ok) {
        snapshotDriver();
        if((ioin>>24)!=0x10){driverClearFailure=5;ok=false;}
        else if((ioin&0x7fu)!=0x40u){driverClearFailure=3;ok=false;}
        else if(gconf!=reg::GCONF_VALUE){driverClearFailure=1;ok=false;}
        else if(shortconf!=tmcPolicy::RECOVERY_SHORT){driverClearFailure=7;ok=false;}
        else if(drvconf!=tmcPolicy::RECOVERY_DRIVE){driverClearFailure=8;ok=false;}
        else if(gstat&tmcPolicy::ALL_STATUS){driverClearFailure=2;ok=false;}
        else if(digitalRead(pin::FAULT)){driverClearFailure=4;ok=false;}
    }
    {Lock l;driverRecovering=false;preparing=driverReady=false;killHardware();}
    if(ok) {
        tmcWrite(reg::GCONF,reg::GCONF_VALUE|1u);
        if(tmcRead(reg::GCONF)!=(reg::GCONF_VALUE|1u)){driverClearFailure=1;ok=false;}
    }
    if(!ok) {
        trip(driverClearFailure==2 || driverClearFailure==4?Fault::Driver:Fault::DriverConfig);
        return comms::FaultPresent; // preserve original trip evidence on failure
    }
    if(!recoveryConditions() || !throttle.clear(millis()))return comms::NotIdle;
    {Lock l;drive.fault=Fault::None;faultIrq=false;}
    launch.idle();faultSnapshot={};faultEdgeCaptured=false;driverInitFailure=0;
    faultCurrentPhase=faultCurrentRaw=faultCurrentZero=-1;faultCurrentRequest=0;
    phaseA=currentFiltered=0;currentEnvelope.reset();currentMeasuredUs=micros();
    currentClock.reset(currentAccepted,micros());
    return comms::Cleared; // remains STOPPED; next Enable recalibrates current zero
}
// Shared with the local GUI: the same throttle qualification grants permission.
static bool requestThrottleEnable() {
    return motorFault()==Fault::None && throttle.enable(millis());
}
static comms::Result enableThrottleRequest() {
    const bool permitted=remoteClearPermit && uint32_t(millis()-remoteClearMs)<2000;
    remoteClearPermit=false; // single use; retries return the saved ACK
    if(!permitted)return comms::ClearRequired;
    if(motorFault()!=Fault::None || throttle.inputFault!=ThrottleMode::None)return comms::FaultPresent;
    auto result=comms::resetCheck(running(),stationary(),throttle.idleReady(millis()),startVoltage(),readySensors());
    if(result!=comms::Cleared)return result;
    if(!requestThrottleEnable())return comms::NotIdle;
    prepareAtIdle(); // existing driver configuration, current-zero calibration and final idle check
    if(motorFault()!=Fault::None || throttle.inputFault!=ThrottleMode::None){stop();return comms::FaultPresent;}
    if(!driverReady || !throttle.armed || !throttle.idleReady(millis()) ||
       !stationary() || !startVoltage() || !readySensors()) {stop();return comms::EnableFailed;}
    // No drive.arm(), PWM or torque command here. Idle demand remains zero.
    return comms::Enabled;
}
static comms::Result handleRemoteCommand(comms::Command cmd) {
    if(cmd.action==comms::Enable){
        if(!remoteClearId || remoteClearId==UINT32_MAX || cmd.id!=remoteClearId+1){
            remoteClearPermit=false;return comms::ClearRequired;
        }
        return enableThrottleRequest();
    }
    remoteClearPermit=false;
    const auto result=clearFaultRequest();
    if(result==comms::Cleared){remoteClearPermit=true;remoteClearMs=millis();remoteClearId=cmd.id;}
    return result;
}
#include "diagnostics.inc"
static void printStatus() {
    unsigned hall;{Lock l;hall=drive.hall.stable;}
    say("{\"revision\":\"%s\",\"ms\":%lu,\"state\":\"%s\",\"fault\":\"%s\",\"requested\":%u,\"armed\":%u,\"idle\":%u,\"throttle\":%.3f,\"throttle_idle_v\":%.3f,\"idle_ms\":%lu,\"target\":%.2f,\"reference\":%.2f,\"speed\":%.2f,\"vm\":%.2f,\"current\":%.2f,\"pcb\":%.1f,\"duty\":%.2f,\"soc\":%.1f,\"hall\":%u,\"gstat\":%lu,\"fault_vm\":%.2f,\"fault_current\":%.2f,\"fault_duty\":%.2f,\"pack_v\":%.3f,\"battery_draw_a\":%.3f,\"charge_a\":%.3f,\"charger_v\":%.3f,\"net_ah\":%.6f,\"soc_capacity_ah\":%.3f,\"soc_seeded\":%u,\"soc_continuous\":%u,\"soc_voltage_seed\":%u,\"soc_sensors_ok\":%u,\"soc_error\":\"%s\",\"soc_failed_address\":%u,\"driver_init_failure\":%u,\"driver_ioin\":%lu,\"driver_gconf\":%lu,\"driver_shortconf\":%lu,\"driver_drvconf\":%lu,\"gstat_age_ms\":%lu,\"fault_pin_edge\":%u,\"fault_edge_gstat\":%lu,\"fault_edge_gstat_age_ms\":%lu,\"fault_edge_duty\":%.3f,\"fault_edge_hall\":%u,\"charging\":%u,\"driver_clear_failure\":%u,\"adc_ready\":%u,\"current_samples\":%lu,\"current_rejected\":%lu,\"current_missed\":%lu,\"current_age_ms\":%lu,\"current_control_updates\":%lu,\"current_foldbacks\":%lu,\"current_envelope_a\":%.3f,\"fault_current_phase\":%d,\"fault_current_raw\":%d,\"fault_current_zero\":%d,\"fault_current_request\":%.3f,\"driver_event_history\":%lu,\"roll_on\":\"%s\",\"match_pct\":%.2f,\"engage_limit_pct\":%.2f,\"roll_pair_v\":%.3f,\"matched_starts\":%lu,\"edge_cnt\":%lu,\"edge_sector\":%d,\"edge_compare\":%lu,\"edge_pb7\":%u,\"edge_ls\":%u}\n",
        cfg::REVISION,(unsigned long)millis(),stateName(),faultName(),throttle.requested,throttle.armed,
        throttle.idleReady(millis()),throttle.volts,throttle.qualificationVolts,
        (unsigned long)(throttle.idleTracking && throttle.fresh(millis())?
            (uint32_t(millis()-throttle.idleSince)>500?500:uint32_t(millis()-throttle.idleSince)):0),
        throttle.target,setpointAmps,measuredMph,vin,
        driverReady?phaseA:0,pcbTemp.valid?pcbTemp.c:-999,dutyPct,socMonitor.counter.seeded?socMonitor.counter.percent:-1,
        hall,(unsigned long)gstat,faultSnapshot.valid?faultSnapshot.vm:-1,
        faultSnapshot.valid?faultSnapshot.amps:-1,faultSnapshot.valid?faultSnapshot.duty:-1,
        socMonitor.counter.last.packV,socMonitor.counter.last.drawA,socMonitor.counter.last.chargeA,
        socMonitor.counter.last.chargerV,socMonitor.counter.netAh,socMonitor.counter.capacityAh,
        socMonitor.counter.seeded,socMonitor.counter.continuous,socMonitor.counter.voltageSeed,
        socMonitor.counter.fresh(millis()),socMonitor.error,unsigned(socMonitor.failedAddress),unsigned(driverInitFailure),
        (unsigned long)ioin,(unsigned long)gconf,(unsigned long)shortconf,(unsigned long)drvconf,
        (unsigned long)(millis()-driverSampleMs),faultEdgeFromPin && faultEdgeCaptured,
        (unsigned long)faultEdgeGstat,(unsigned long)faultEdgeGstatAge,
        pwmPeriod?100.0f*float(faultEdgeCompare)/pwmPeriod:0,unsigned(faultEdgeHall),
        unsigned(charging()),unsigned(driverClearFailure),unsigned(adcReady),
        (unsigned long)currentAccepted,(unsigned long)currentRejected,(unsigned long)currentMissed,
        (unsigned long)(millis()-currentSampleMs),(unsigned long)currentControlUpdates,
        (unsigned long)currentFoldbacks,currentEnvelope.amps,faultCurrentPhase,
        faultCurrentRaw,faultCurrentZero,faultCurrentRequest,(unsigned long)(gstat&tmcPolicy::EVENT_HISTORY),
        flying::name(rollOn.mode),rollOn.matchPct,rollOn.limitPct,rollOn.pairV,(unsigned long)matchedStarts,
        (unsigned long)edgeCnt,int(edgeSector),(unsigned long)edgeCompare,
        unsigned((edgePort>>7)&1u),unsigned((edgePort>>13)&7u));
}
static void command(const char *s) {
    if(!strcmp(s,"start") || !strcmp(s,"throttle") || !strcmp(s,"stop") || !strcmp(s,"reset") || !strcmp(s,"fullclear"))remoteClearPermit=false;
    if(!strcmp(s,"stop")) {stop();say("STOP accepted. Drive inhibited; wheel coasts.\n");}
    else if(!strcmp(s,"start") || !strcmp(s,"throttle")) {
        if(requestThrottleEnable())say("ENABLE accepted. Waiting for healthy VM/sensors.\n");
        else say("ENABLE blocked: clear faults and hold throttle at 0.35-1.00 V for 0.5 s.\n");
    } else if(!strcmp(s,"reset")) {
        const auto result=clearFaultRequest();
        if(result==comms::FaultPresent && driverClearFailure)
            say("CLEAR refused: driver verification failed (%u), GSTAT=0x%04lX. Motor remains disabled.\n",
                unsigned(driverClearFailure),(unsigned long)gstat);
        else if(result!=comms::Cleared)
            say("CLEAR blocked: idle throttle, stationary wheel, healthy VM/sensors required.\n");
        else {
            say("Driver protection clear verified; remains STOPPED. Enable still checks the driver before arming.\n");
        }
    } else if(!strcmp(s,"fullclear")) {
        const auto result=fullClearRequest();
        if(result==comms::Cleared)
            say("FULL CLEAR verified: driver reinitialized; STOPPED. Press Enable throttle separately.\n");
        else if(result==comms::FaultPresent)
            say("FULL CLEAR failed: driver check %u, GSTAT=0x%04lX. Remains disabled.\n",unsigned(driverClearFailure),(unsigned long)gstat);
        else say("FULL CLEAR refused (%u): release throttle, stop wheel, healthy 34-38 V VM/sensors required.\n",unsigned(result));
    } else if(!strncmp(s,"soc ",4)) {
        float capacity=0,percent=0;char tail=0;
        const bool stopped=!running() && stationary() && !throttle.requested;
        const bool fresh=socMonitor.counter.fresh(millis());
        if(sscanf(s,"soc seed %f %f %c",&capacity,&percent,&tail)==2) {
            if(stopped && fresh && socMonitor.counter.seed(capacity,percent))say("SOC initialized. Session coulomb counting active.\n");
            else say("SOC refused: STOP, fresh sensors, capacity 1-100 Ah and SOC 0-100 required.\n");
        } else if(sscanf(s,"soc estimate %f %c",&capacity,&tail)==1) {
            percent=battery::roughRestedPercent(socMonitor.counter.last.packV);
            if(stopped && fresh &&
               socMonitor.counter.seed(capacity,percent,true))say("SOC initialized from GENERIC rested voltage estimate; not calibrated.\n");
            else say("SOC estimate refused: STOP, fresh sensors and valid 39-54.6 V pack required.\n");
        } else say("SOC commands: soc seed <Ah> <percent> | soc estimate <Ah>\n");
    }
    else if(!strcmp(s,"diagnostics"))requestDiagnosticHistory();
    else if(!strncmp(s,"hello ",6))say("%s\n",s);
    else if(!strcmp(s,"ping"))say("pong\n");
    else if(strcmp(s,"status"))say("Commands: start | stop | reset | fullclear | status | ping\n");
    printStatus();
}
static void serviceCommands() {
    static char line[80];static unsigned used=0;static bool overflow=false;
    for(unsigned i=0;i<32;++i) {
        int c=labrtt::read();if(c<0)break;
        if(c=='\r' || c=='\n') {
            if(!overflow && used) {line[used]=0;command(line);}
            used=0;overflow=false;
        } else if(c<32 || c>126 || used>=sizeof(line)-1)overflow=true;
        else line[used++]=char(c);
    }
}
#include "comms.inc"
#include "setup.inc"
void loop() {
    {Lock l;heartbeat=drive.ticks;}
    IWatchdog.reload();captureDriverAfterShutdown();serviceCommands();
    // A clear/enable cannot erase an unrecorded snapshot: capture precedes commands.
    {Lock l;if(drive.fault==Fault::None && faultRecorder.latched)faultRecorder.reset();}
    uint32_t now=millis(),us=micros();
    if(uint32_t(us-lastSampleUs)>=1000) {lastSampleUs=us;sampleCurrentAndBus();recordDiagnosticSample();}
    if(uint32_t(now-lastThermalMs)>=50) {lastThermalMs=now;temperatures();}
    if(uint32_t(now-lastControlMs)>=10) {
        lastControlMs=now;
        updateSpeedMeasurement();sampleThrottle();serviceThrottle();
    }
    serviceCurrentControl();
    if(driverReady && uint32_t(now-lastDriverMs)>=100) {
        lastDriverMs=now;snapshotDriver();
        if(tmcPolicy::fatal(gstat))trip(Fault::Driver);
        else if(!tmcPolicy::configValid(gconf,shortconf))trip(Fault::DriverConfig);
    }
    // A single bounded bus transaction per call; motor IRQs remain enabled.
    socMonitor.service(millis(),!charging() && !running() && measuredMph==0 && throttle.target==0);
    serviceComms(millis());
    if(uint32_t(now-lastLogMs)>=200) {lastLogMs=now;printStatus();printDiagnosticSummary();}
    serviceDiagnosticHistory();
    digitalWrite(pin::LED,running()?((now/100)&1):((now/500)&1));serviceTx();
}
