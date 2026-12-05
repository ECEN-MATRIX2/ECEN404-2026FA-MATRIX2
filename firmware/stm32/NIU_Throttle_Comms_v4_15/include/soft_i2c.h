#pragma once
#include <stdint.h>

// IO supplies open-drain pins and monotonic us(); interrupts remain enabled.
// No transaction can monopolize the main loop beyond 3 ms plus one ISR latency.
template<class IO> class SoftI2c {
    IO& io;uint32_t begun=0;
    bool timeLeft() {return uint32_t(io.us()-begun)<3000;}
    bool highClock() {
        io.scl(true);uint32_t start=io.us();
        while(!io.clock())if(!timeLeft() || uint32_t(io.us()-start)>100)return false;
        io.delay();return timeLeft();
    }
    bool start() {
        io.sda(true);io.delay();if(!highClock() || !io.data())return false;
        io.sda(false);io.delay();io.scl(false);return timeLeft();
    }
    bool put(uint8_t v) {
        for(unsigned n=0;n<8;++n) {
            io.sda(v&0x80);io.delay();if(!highClock())return false;
            io.scl(false);v<<=1;
        }
        io.sda(true);io.delay();if(!highClock())return false;
        bool ack=!io.data();io.scl(false);return ack && timeLeft();
    }
    bool get(uint8_t& v,bool ack) {
        v=0;io.sda(true);
        for(unsigned n=0;n<8;++n) {
            io.delay();if(!highClock())return false;
            v=uint8_t((v<<1)|(io.data()?1:0));io.scl(false);
        }
        io.sda(!ack);io.delay();if(!highClock())return false;
        io.scl(false);io.sda(true);return timeLeft();
    }
    bool finish(bool ok) {
        io.scl(false);io.sda(false);io.delay();
        bool clockOk=highClock();io.sda(true);io.delay();
        return ok && clockOk && io.data() && timeLeft();
    }
public:
    explicit SoftI2c(IO& p):io(p){}
    bool recover() {
        begun=io.us();io.sda(true);
        for(unsigned n=0;n<9 && !io.data();++n) {
            io.scl(false);io.delay();if(!highClock())return finish(false);
        }
        return finish(true);
    }
    bool write16(uint8_t address,uint8_t reg,uint16_t v) {
        begun=io.us();
        bool ok=start() && put(uint8_t(address<<1)) && put(reg) && put(v>>8) && put(v&255);
        return finish(ok);
    }
    bool read16(uint8_t address,uint8_t reg,uint16_t& v) {
        begun=io.us();uint8_t hi=0,lo=0;
        bool ok=start() && put(uint8_t(address<<1)) && put(reg) && start() &&
            put(uint8_t((address<<1)|1)) && get(hi,true) && get(lo,false);
        ok=finish(ok);if(ok)v=uint16_t((uint16_t(hi)<<8)|lo);return ok;
    }
};
