#include <cassert>
#include <cstdio>
#include <initializer_list>
#include "throttle_mode.h"
#include "current_regulator.h"
#include "launch_support.h"
static uint32_t now=0;
static void settle(ThrottleMode& t,float v,unsigned duration=1000) {
    for(unsigned i=0;i<duration;i+=10){now+=10;t.sample(v,now);}
}
int main(){
    ThrottleMode t;settle(t,.63f);
    assert(t.canArm(now) && t.authorize(now) && !t.wantsDrive(now));
    // Steady-state endpoints and quarter-scale points from the requested map.
    const float voltages[]={1.00f,1.335f,1.67f,2.005f,2.34f,2.50f};
    const float amps[]={0,.75f,1.5f,2.25f,3,3};
    for(unsigned i=0;i<6;++i){
        settle(t,voltages[i]);assert(fabsf(t.target-amps[i])<.001f);
    }
    // Every tested dead-zone voltage removes drive immediately from full request.
    for(float v:{.20f,.35f,.46f,.63f,.80f,.99f,1.00f}) {
        settle(t,2.34f);assert(t.wantsDrive(now));
        now+=10;t.sample(v,now);
        assert(t.target==0 && t.reference==0 && !t.wantsDrive(now) && t.armed);
    }
    // A short to ground still requests zero, with the existing signal fault.
    settle(t,2.34f);now+=10;t.sample(0,now);
    assert(t.target==0 && !t.wantsDrive(now));
    now+=50;t.sample(0,now);
    assert(t.inputFault==ThrottleMode::Signal && !t.armed);
    // Starting anywhere in the healthy released band qualifies with no host.
    for(float v:{.35f,.46f,.63f,.80f,1.00f}) {
        t={};settle(t,v);assert(t.idleReady(now) && t.authorize(now));
        assert(t.target==0 && !t.wantsDrive(now));
    }
    // Hysteresis: no initial engagement until 1.02 V is qualified.
    t={};settle(t,.63f);assert(t.authorize(now));
    settle(t,1.019f);assert(!t.wantsDrive(now) && t.target==0);
    settle(t,1.02f);assert(t.wantsDrive(now));
    assert(fabsf(t.target-3*(1.02f-1.00f)/(2.34f-1.00f))<.001f);
    settle(t,1.01f);assert(t.wantsDrive(now)); // remains engaged above release
    now+=10;t.sample(1.00f,now);assert(!t.wantsDrive(now) && t.target==0);
    // Do not qualify a held command as idle, even inside the hysteresis band.
    for(float v:{1.001f,1.01f,1.02f,1.67f,2.34f,3.10f,0.f,.2f,3.3f,NAN}) {
        t={};settle(t,v);assert(!t.canArm(now));
    }
    // Isolated engage-level spikes after arming cannot create torque requests.
    t={};settle(t,.63f);assert(t.authorize(now));
    for(unsigned n=0;n<100;++n){
        now+=10;t.sample(n%5==0?1.04f:.63f,now);
        assert(!t.wantsDrive(now) && t.target==0);
    }
    // A deliberate movement has a positive request by the third fresh sample.
    for(unsigned n=0;n<3;++n){now+=10;t.sample(1.03f,now);}
    assert(t.wantsDrive(now) && t.target>0 && t.target<.1f);
    float d=10;
    for(unsigned n=0;n<1000;++n)d=currentDuty(3,2.5f,.01f,95,d);
    assert(d>10);
    LaunchSupport l;l.begin(0,50,true);assert(l.request(.2f,0,50)==.2f);
    l.begin(0,50,false);assert(l.request(.2f,0,50)==1);
    puts("PASS: 0-1 V zero request, 1-2.34 V current map, quarter points, hysteresis, noisy release, held startup and signal fault retention");
}
