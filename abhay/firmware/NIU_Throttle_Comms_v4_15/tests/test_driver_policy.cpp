#include <cassert>
#include <cstdio>
#include <initializer_list>
#include "tmc_policy.h"
int main(){
    assert(tmcPolicy::GCONF==0); // individual control, gain 5, no direct-event FAULT
    const uint32_t old=0x10010606,newConfig=tmcPolicy::shortConfig(old);
    assert(newConfig==0x13010606);
    for(uint32_t c=0;c<65536;++c) {
        const uint32_t value=c|(3u<<16)|(1u<<20)|(3u<<29);
        const uint32_t result=tmcPolicy::shortConfig(value);
        assert(tmcPolicy::configValid(0,result));
        assert((value&0x13ffffu)==(result&0x13ffffu)); // thresholds/filter/delay untouched
        assert(!tmcPolicy::configValid(4,result));
        assert(!tmcPolicy::configValid(0,result|(1u<<29)));
        assert(!tmcPolicy::configValid(0,result|(1u<<30)));
        assert(!tmcPolicy::configValid(0,result&~(3u<<24)));
        assert(!tmcPolicy::configValid(0,result&~(1u<<28)));
    }
    // History alone is not a final shutdown. Every actual latch still trips.
    for(unsigned bits=0;bits<8;++bits) {
        uint32_t history=(bits&1?0x10:0)|(bits&2?0x100:0)|(bits&4?0x1000:0);
        assert(!tmcPolicy::fatal(history));
        for(unsigned bit:{0u,1u,2u,3u,5u,6u,9u,10u,13u,14u})
            assert(tmcPolicy::fatal(history|(1u<<bit)));
    }
    puts("PASS: driver factory retry policy; thresholds/delay/filter preserved; history alone allowed; every latched protection fault rejected");
}

