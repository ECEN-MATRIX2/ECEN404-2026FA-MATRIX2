#pragma once
#include <stdint.h>

// TMC6200 Rev1.08, sections 5.1 and 7.2. Each detected event still switches
// the affected bridge off. The chip may retry in subsequent chopper cycles;
// repeated events reach its latched shutdown and require an explicit clear.
namespace tmcPolicy {
constexpr uint32_t GCONF=0; // individual HS/LS, gain 5, FAULT on final shutdown
constexpr uint32_t ALL_STATUS=0x777fu;
constexpr uint32_t EVENT_HISTORY=0x1110u; // shortdet_u/v/w, not s2g/s2vs latch bits
constexpr uint32_t FATAL_STATUS=ALL_STATUS&~EVENT_HISTORY;
constexpr uint32_t DISABLE_MASK=(1u<<29)|(1u<<30);
constexpr uint32_t RETRIES=3u<<24; // documented factory default, bounded in silicon
constexpr uint32_t PARALLEL=1u<<28;
// This board's previously verified power-on settings: level 6/6, 1 us
// filter, 750 ns delay; medium gate strength and four BBM clocks.
// Full clear reloads these operating registers, never OTP/clock trim.
constexpr uint32_t RECOVERY_SHORT=0x13010606u;
constexpr uint32_t RECOVERY_DRIVE=0x00080004u;
inline uint32_t shortConfig(uint32_t existing) {
    return (existing&~(DISABLE_MASK|RETRIES))|RETRIES|PARALLEL;
}
inline bool configValid(uint32_t gconf,uint32_t shortconf) {
    return gconf==GCONF && !(shortconf&DISABLE_MASK) &&
        (shortconf&(RETRIES|PARALLEL))==(RETRIES|PARALLEL);
}
inline bool fatal(uint32_t gstat) {return (gstat&FATAL_STATUS)!=0;}
}
