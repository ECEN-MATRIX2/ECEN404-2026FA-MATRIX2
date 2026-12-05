#include <cassert>
#include <cstdarg>
#include <cstdio>
#include <string>
#include <vector>
#include "fault_recorder.h"
#include "battery_soc.h"
#include "tmc_policy.h"
using namespace diagnostic;
struct Lock {Lock(){} ~Lock(){}};
constexpr unsigned GPIO_PIN_5=32,GPIO_PIN_7=128,TIM_BDTR_MOE=0x8000;
struct {unsigned ODR=0,IDR=0;} gpio;
struct {unsigned BDTR=0;} timer;
auto *GPIOB=&gpio;auto *TIM1=&timer;
bool driverReady=false,driverRecovering=false,adcReady=true,currentCalibrated=true,currentSampleValid=true;
struct {bool running=false;unsigned duty=0;} drive;
uint32_t clockUs=200000;
uint32_t micros(){return clockUs;}
uint32_t millis(){return clockUs/1000;}
Recorder faultRecorder;
bool faultEdgeCaptured=true;
uint32_t faultEdgeGstat=0,faultEdgeGstatAge=20,gstat=0,driverSampleMs=100;
uint32_t vmReadUs=0,vmAdc=2000,currentMeasuredUs=0,pwmPeriod=1000;
float vin=36,phaseA=.5;
struct {battery::Counter counter;} socMonitor;
char tx[4096];unsigned txHead=0,txTail=0;
std::vector<std::string> lines;
void say(const char* fmt,...) {
    char b[2048];va_list a;va_start(a,fmt);int n=vsnprintf(b,sizeof b,fmt,a);va_end(a);
    assert(n>0 && n<int(sizeof b));lines.emplace_back(b);
}
namespace reg {constexpr unsigned GSTAT=1,IOIN=4,GCONF=0,SHORT_CONF=9,DRV_CONF=10;}
unsigned spiReads=0;bool spiGood=true;
uint32_t tmcRead(unsigned a) {
    ++spiReads;
    if(!spiGood)return 0xffffffff;
    if(a==reg::GSTAT)return 1u<<13;
    if(a==reg::IOIN)return 0x10000000;
    if(a==reg::SHORT_CONF)return 0x13010606;
    if(a==reg::DRV_CONF)return 0x80004;
    return 0;
}
// Compile the actual production diagnostics with read-only SPI mock. No
// tmcWrite/enable/clear implementation exists: any such use fails compilation.
#include "../src/diagnostics.inc"
int main() {
    Recorder r;
    for(unsigned i=0;i<150;++i)r.push({1000*i,0,float(i),.3f,2,2000,true,true});
    assert(r.count==128 && r.get(0).us==22000 && r.get(127).us==149000);
    r.mark(150000);r.mark(150001);assert(r.atUs==150000 && r.event==1);
    for(unsigned i=0;i<45;++i)r.push({150000+1000*i,0,36,99,0,2000,true,false});
    assert(r.ready() && r.size()==160 && r.get(159).us==181000);
    Range range;for(unsigned i=0;i<r.size();++i)range.add(r.get(i));
    assert(range.phasePeak==.3f && range.phaseSamples==128);
    r.reset();r.mark(0xfffffff0);assert(r.event==2 && r.size()==0 && r.atUs==0xfffffff0);

    faultRecorder.mark(199000);driverReady=true;captureDriverAfterShutdown();assert(spiReads==0);
    driverReady=false;drive.running=true;captureDriverAfterShutdown();assert(spiReads==0);
    drive.running=false;gpio.ODR=GPIO_PIN_5;captureDriverAfterShutdown();assert(spiReads==0);
    gpio.ODR=0;timer.BDTR=TIM_BDTR_MOE;captureDriverAfterShutdown();assert(spiReads==0);
    timer.BDTR=0;driverRecovering=true;captureDriverAfterShutdown();assert(spiReads==0);
    driverRecovering=false;
    socMonitor.counter.last={.7f,0,50,0,100,true};captureDriverAfterShutdown();
    assert(spiReads==6 && postFault.valid && postFault.status==8192);
    assert(postFault.beforeStatus==0 && postFault.beforeAgeMs==20 && postFault.batteryAgeMs==100);
    captureDriverAfterShutdown();assert(spiReads==6); // first snapshot immutable
    for(unsigned i=0;i<32;++i) {clockUs+=1000;vmReadUs=clockUs;recordDiagnosticSample();}
    assert(!faultRecorder.get(0).phaseValid); // shutdown current is not invented zero
    finishDiagnosticRanges();assert(postFault.historyReady && postFault.before.phaseSamples==0);
    requestDiagnosticHistory();for(unsigned i=0;i<33;++i)serviceDiagnosticHistory();
    assert(!diagnosticDump && lines.back().find("fault_history_end")!=std::string::npos);
    for(const auto& line:lines)printf("%s",line.c_str());
    faultRecorder.reset();faultRecorder.mark(clockUs);spiGood=false;captureDriverAfterShutdown();
    assert(!postFault.valid && postFault.event==2);
    // Missing sensor data must remain explicitly null, never a plausible zero.
    socMonitor.counter.invalidate();faultRecorder.reset();faultRecorder.mark(clockUs+1);
    captureDriverAfterShutdown();printDiagnosticSummary();
    assert(lines.back().find("\"battery_draw_a\":null")!=std::string::npos);
    printf("PASS: history order/freeze/rearm, disabled-only SPI, invalid SPI, sample validity, nonblocking replay\n");
}
