#include <stdio.h>
#include <map>
#include <utility>
#include "ina237_pair.h"
#include "soft_i2c.h"
#define CHECK(x) do{if(!(x)){printf("FAIL %d: %s\n",__LINE__,#x);return 1;}}while(0)
struct Bus {
    std::map<std::pair<int,int>,uint16_t> r;
    bool bad=false;unsigned operations=0;
    Bus(){for(int a:{0x40,0x41}){r[{a,0x3e}]=0x5449;r[{a,0xb}]=2;r[{a,5}]=15040;}}
    bool read16(uint8_t a,uint8_t reg,uint16_t& v){++operations;if(bad)return false;v=r[{a,reg}];return true;}
    bool write16(uint8_t a,uint8_t reg,uint16_t v){++operations;if(bad)return false;r[{a,reg}]=v;return true;}
};
struct StuckPins {
    uint32_t time=0;bool clockHigh=false,dataHigh=true;
    void scl(bool){} void sda(bool){} bool clock(){return clockHigh;} bool data(){return dataHigh;}
    uint32_t us(){return time++;} void delay(){time+=8;}
};
int main(){
    CHECK(fabsf(battery::amps(1000)-1)<1e-5f);
    CHECK(fabsf(battery::amps(uint16_t(-1000))+1)<1e-5f);
    CHECK(fabsf(battery::volts(15040)-47)<1e-5f);
    battery::Counter c;CHECK(!c.valid(0));CHECK(c.seed(10,50));
    battery::Reading r;r.valid=true;r.packV=47;r.drawA=2;r.chargeA=0;
    for(uint32_t t=0;t<=3600000;t+=100){r.at=t;c.sample(r);}
    CHECK(fabsf(c.percent-30)<.1f);CHECK(fabsf(c.netAh+2)<.003f);
    CHECK(c.seed(10,50));r.drawA=.1f;r.chargeA=1.1f;
    for(uint32_t t=0;t<=3600000;t+=100){r.at=t;c.sample(r);}
    CHECK(fabsf(c.percent-60)<.1f);
    const float beforeGap=c.percent;
    r.at+=1000;c.sample(r);CHECK(!c.continuous && c.valid(r.at));
    CHECK(c.percent==beforeGap); // no guessed charge during missing time
    CHECK(c.seed(10,99));r.drawA=-2;r.chargeA=0; // reverse current signed correctly
    for(uint32_t t=0;t<=3600000;t+=100){r.at=t;c.sample(r);}
    CHECK(c.percent==100);
    c.invalidate();CHECK(!c.valid(r.at));CHECK(!c.seed(NAN,50));CHECK(!c.seed(0,50));
    CHECK(c.seed(7.6f,50));r.drawA=1;r.at=0xffffff00u;c.sample(r);r.at+=400;c.sample(r);
    CHECK(c.continuous);CHECK(!c.fresh(r.at+501));
    CHECK(isnan(battery::roughRestedPercent(36))); // regulated VM is not pack SOC
    CHECK(battery::roughRestedPercent(48.1f)>30 && battery::roughRestedPercent(48.1f)<40);
    Bus b;b.r[{0x40,4}]=1000;b.r[{0x41,4}]=0;
    Ina237Pair<Bus> pair(b);bool got=false;
    for(uint32_t t=0;t<1000;t+=2){auto prev=b.operations;got|=pair.service(t);CHECK(b.operations-prev<=1);}
    CHECK(got && pair.counter.last.valid);CHECK(fabsf(pair.counter.last.drawA-1)<1e-5f);
    CHECK(fabsf(pair.counter.last.packV-47.005f)<.001f);
    CHECK(pair.counter.seed(7.6f,50));b.bad=true;
    for(uint32_t t=1000;t<1500;t+=2)pair.service(t);
    CHECK(!pair.counter.last.valid && !pair.counter.continuous);
    Bus overflow;overflow.r[{0x40,0xb}]=0x202;Ina237Pair<Bus> bad(overflow);
    for(uint32_t t=0;t<500;t+=2)bad.service(t);
    CHECK(!bad.counter.last.valid);CHECK(bad.failedAddress==0x40);
    StuckPins pins;SoftI2c<StuckPins> wire(pins);uint16_t value=123;
    CHECK(!wire.read16(0x40,5,value));CHECK(pins.time<500 && value==123);
    pins.clockHigh=true;pins.dataHigh=false;pins.time=0;
    CHECK(!wire.recover());CHECK(pins.time<1000);
    battery::Counter automatic;
    battery::Reading first;first.valid=true;first.at=80;first.packV=52.54f;first.drawA=.04f;
    automatic.sample(first);
    CHECK(automatic.valid(80) && automatic.voltageSeed && automatic.capacityAh==7.6f);
    CHECK(automatic.percent>86 && automatic.percent<86.3f); // first reading, not after a delay
    const float initial=automatic.percent;
    // A later load sag changes measured V, not the already-initialized SOC baseline.
    first.at+=100;first.packV=45;first.drawA=2;automatic.sample(first);
    CHECK(automatic.percent<initial && automatic.percent>initial-.001f);
    automatic.invalidate();const float held=automatic.percent;
    CHECK(!automatic.valid(first.at) && automatic.seeded);
    first.at+=3000;first.packV=54;first.drawA=.1f;first.chargeA=1.1f;automatic.sample(first);
    CHECK(automatic.valid(first.at) && !automatic.continuous && automatic.percent==held);
    first.at+=100;automatic.sample(first);CHECK(automatic.percent>held);
    // Startup while charging is immediate too; accuracy of the voltage seed is approximate.
    battery::Counter chargingStart;chargingStart.sample(first);
    CHECK(chargingStart.valid(first.at) && chargingStart.percent>95);
    battery::Counter reboot;first.packV=52.54f;first.at=80;reboot.sample(first);
    CHECK(reboot.valid(80) && reboot.percent>86 && reboot.percent<86.3f);
    battery::Counter absent;first.valid=false;absent.sample(first);CHECK(!absent.seeded);
    first.valid=true;first.packV=36;absent.sample(first);CHECK(!absent.seeded);
    first.packV=52.54f;absent.sample(first);CHECK(absent.valid(first.at));
    // Sensor driver must automatically initialize and recover with no command from either GUI.
    Bus autoBus;Ina237Pair<Bus> autoPair(autoBus);uint32_t firstValid=99999;
    for(uint32_t t=0;t<500;t+=2)if(autoPair.service(t) && firstValid==99999)firstValid=t;
    CHECK(firstValid<150 && autoPair.counter.valid(498));
    const float beforeFailure=autoPair.counter.percent;autoBus.bad=true;
    for(uint32_t t=500;t<800;t+=2)autoPair.service(t);
    CHECK(!autoPair.counter.valid(798));autoBus.bad=false;
    for(uint32_t t=800;t<2200;t+=2)autoPair.service(t);
    CHECK(autoPair.counter.valid(2198) && !autoPair.counter.continuous);
    CHECK(autoPair.counter.percent==beforeFailure);
    // A plausible startup transient used to leave ~0.7% stuck at 51.9 V.
    battery::Counter estimate; battery::Reading s{.07f,0,39.75f,0,100,true};
    estimate.sample(s);CHECK(estimate.percent<1 && estimate.valid(100));
    s.packV=51.906f;
    for(unsigned i=0;i<9;++i){s.at+=100;estimate.sample(s);}
    CHECK(estimate.percent>81 && estimate.percent<81.3f && !estimate.confirmStartup);
    CHECK(estimate.netAh<0 && fabs(estimate.netAh)<.00003);
    // The load gate and charge-mode signal both block voltage corrections.
    s.packV=45;s.drawA=1;
    for(unsigned i=0;i<300;++i){s.at+=100;estimate.sample(s);}
    CHECK(estimate.percent>80.8f);
    s.packV=54;s.drawA=0;s.chargeA=0;
    float heldPercent=estimate.percent;
    for(unsigned i=0;i<300;++i){s.at+=100;estimate.sample(s,false);}
    CHECK(fabsf(estimate.percent-heldPercent)<.001f);
    // One outlier and a sensor gap do not adjust a confirmed estimate.
    s.packV=40;s.at+=100;estimate.sample(s);estimate.invalidate();
    s.at+=5000;s.packV=52.54f;estimate.sample(s);
    CHECK(fabsf(estimate.percent-heldPercent)<.001f);
    const double measuredAh=estimate.netAh;
    for(unsigned i=0;i<400;++i){s.at+=100;estimate.sample(s);}
    CHECK(estimate.percent>heldPercent+.4f && estimate.percent<heldPercent+.7f);
    CHECK(estimate.netAh==measuredAh);
    puts("PASS: immediate seed, correction of bad boot estimate, stable-idle reconciliation, blocked load/charging corrections, gaps and measured Ah");
}
