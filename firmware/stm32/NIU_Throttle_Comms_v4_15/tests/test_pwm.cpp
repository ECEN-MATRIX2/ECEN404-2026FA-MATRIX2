#include <stdint.h>
#include <cassert>
#include <cstdio>
#include <initializer_list>
#include "config.h"
constexpr unsigned TIM_BDTR_MOE=1,TIM_EGR_UG=1,GPIO_PIN_5=1u<<5,GPIO_PIN_13=1u<<13,GPIO_PIN_14=1u<<14,GPIO_PIN_15=1u<<15;
struct Event {Event& operator=(unsigned);};
struct Compare {
    unsigned pending=0,active=0;
    Compare& operator=(unsigned v){pending=v;return *this;}
    Compare& operator=(const Compare& other){pending=other.pending;return *this;}
    operator unsigned()const{return pending;}
    void rollover(){active=pending;}
};
struct Timer {
    unsigned BDTR=0,CNT=0;
    Compare CCR1,CCR2,CCR3;
    Event EGR;
    void tick(unsigned n){while(n--){if(++CNT==1000){CNT=0;CCR1.rollover();CCR2.rollover();CCR3.rollover();}}}
    unsigned high()const {
        if(!(BDTR&TIM_BDTR_MOE))return 0;
        return (CNT<CCR1.active?4:0)|(CNT<CCR2.active?2:0)|(CNT<CCR3.active?1:0);
    }
} timer;
Event& Event::operator=(unsigned v){if(v&TIM_EGR_UG){timer.CNT=0;timer.CCR1.rollover();timer.CCR2.rollover();timer.CCR3.rollover();}return *this;}
struct SetReset {
    unsigned output=0;
    SetReset& operator=(uint32_t v){output=(output|(v&65535))&~(v>>16);return *this;}
};
struct Port {SetReset BSRR;} port;
Timer* TIM1=&timer;Port* GPIOB=&port;bool pwmReady=true;
static uint32_t pwmEpoch=0,pwmChangedUs=0,pwmCompare=0;
static uint32_t pwmPeriod=1000;
static int pwmSector=-1;
uint32_t micros(){return 0;}
#include "pwm_functions.generated.h"
static unsigned low(){auto b=port.BSRR.output;return ((b&GPIO_PIN_15)?1:0)|((b&GPIO_PIN_14)?2:0)|((b&GPIO_PIN_13)?4:0);}
int main(){
    for(unsigned offset=0;offset<1000;offset+=17){
        timer=Timer{};port=Port{};timer.CNT=offset;phaseSector(-1,0);
        for(int sector=0;sector<6;++sector){
            phaseSector(-1,0);assert(timer.high()==0 && low()==0);
            timer.tick(1000); // existing full blank interval flushes zero CCRs
            phaseSector(sector,300);
            assert(timer.high()==0); // no stale pulse from previous sector
            for(unsigned i=0;i<1000;++i){timer.tick(1);assert(!(timer.high()&low()));}
            // A duty increase in the middle of a period must not change active CCR.
            unsigned old1=timer.CCR1.active,old2=timer.CCR2.active,old3=timer.CCR3.active;
            phaseSector(sector,700);
            assert(timer.CCR1.active==old1 && timer.CCR2.active==old2 && timer.CCR3.active==old3);
            timer.tick(1000);
            port.BSRR=GPIO_PIN_5;killHardware();assert(!timer.high() && !low());
            assert(!(port.BSRR.output&GPIO_PIN_5));
        }
    }
    for(int sector=0;sector<6;++sector){
        const unsigned phaseMasks[6]={1,1,2,2,4,4}; // U=CCR3, V=CCR2, W=CCR1
        const unsigned activeMask=phaseMasks[sector];
        for(unsigned request: {0u,899u,900u,901u,950u,1000u,65535u}){
            phaseSector(-1,0);
            phaseSector(sector,static_cast<uint16_t>(request));
            const unsigned expected=request<900?request:900;
            assert(pwmCompare==expected);
            timer.tick(1000);
            unsigned highTicks=0;
            for(unsigned tick=0;tick<1000;++tick){
                assert((timer.high()&~activeMask)==0);
                if(timer.high())++highTicks;
                timer.tick(1);
            }
            assert(highTicks==expected);
        }
        pwmPeriod=999;phaseSector(sector,999);
        assert(pwmCompare==899); // 900 ticks would exceed 90% of this period
        pwmPeriod=1000;
    }
    puts("PASS: PWM preload and kill, all six sectors, 90% applied limit and tick rounding");
}
