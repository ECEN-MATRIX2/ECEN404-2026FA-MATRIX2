#include <cassert>
#include <cstdio>
#include <initializer_list>
#include "current_sampling.h"
static uint32_t now=1000,pwmEpoch=1,pwmChangedUs=0,pwmCompare=150;
static int pwmSector=0;
static bool driverReady=true,faultIrq=false,charge=false;
static unsigned cost=4,changeMode=0,reads=0;
static uint32_t currentRejected=0,currentMissed=0,pwmPeriod=1000;
struct Lock{Lock(){} ~Lock(){}};
uint32_t micros(){return now++;}
bool charging(){return charge;}
namespace pin {constexpr unsigned CURRENT[]={2,1,0};}
struct Counter {operator uint32_t()const{return (now%50)*20;}};
struct Timer{Counter CNT;} timer;
auto TIM1=&timer;
int readADC(unsigned){++reads;now+=cost;if(changeMode==1)++pwmEpoch;return changeMode==2?-1:1500;}
#include "sampling_functions.generated.h"
int main(){
    uint32_t qualified=0;
    for(uint32_t period:{1000u,8400u}) {
        const auto g=sampling::ticksForUs(period,5),r=sampling::ticksForUs(period,6);
        for(uint32_t cmp=1;cmp<period;cmp+=3)for(uint32_t start=0;start<period;start+=3) {
            const unsigned region=sampling::region(start,cmp,period,r);
            if(!region)continue;
            ++qualified;
            const uint32_t left=region==1?0:cmp,right=region==1?cmp:period;
            assert(start>=left+g && start+r<=right-g);
            sampling::Frame f{7,0,cmp,0};
            assert(sampling::ready(f,100,start,period));
            assert(sampling::accept(f,f,start,start+r,6,period));
            assert(!sampling::accept(f,f,start,right,6,period));
            auto other=f;++other.epoch;
            assert(!sampling::accept(f,other,start,start+r,6,period));
            assert(!sampling::accept(f,f,start,start+r,50,period));
        }
    }
    sampling::Frame f{1,100,30,5};
    assert(!sampling::ready(f,154,500,1000));
    assert(sampling::ready(f,155,500,1000));
    f.changedUs=UINT32_MAX-20;assert(!sampling::ready(f,20,500,1000));
    assert(sampling::ready(f,40,500,1000));
    f={1,0,0,-1};assert(!sampling::ready(f,4,0,1000));assert(sampling::ready(f,5,0,1000));
    assert(!sampling::accept({1,0,150,0},{1,0,150,0},900,100,10,1000));
    // Run the actual firmware acquisition function at every carrier offset/duty.
    for(unsigned cmp:{1u,30u,150u,500u,950u})for(unsigned offset=0;offset<50;++offset) {
        now=1000+offset;pwmCompare=cmp;cost=4;changeMode=0;
        int raw=0;assert(readQuietCurrent(0,raw) && raw==1500);
    }
    now=2000;changeMode=1;int raw=0;assert(!readQuietCurrent(1,raw));
    assert(currentRejected>0 && currentMissed>0);
    changeMode=2;assert(!readQuietCurrent(1,raw));
    changeMode=0;cost=25;assert(!readQuietCurrent(1,raw)); // interrupted conversion
    cost=4;driverReady=false;auto n=reads;assert(!readQuietCurrent(0,raw) && n==reads);
    driverReady=true;charge=true;assert(!readQuietCurrent(0,raw) && n==reads);
    charge=false;faultIrq=true;assert(!readQuietCurrent(0,raw) && n==reads);
    printf("PASS: %lu qualified PWM windows; actual acquisition at all carrier offsets; edge/epoch/wrap/timeout/fault/charge rejection\n",(unsigned long)qualified);
}

