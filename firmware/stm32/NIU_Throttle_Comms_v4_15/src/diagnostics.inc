// Diagnostics never issue motor commands or write driver registers. All SPI
// runs in the main loop AFTER the existing immediate gate/DRV_EN shutdown.
// TMC6200 GSTAT may clear when DRV_EN goes low: zero here is inconclusive.
static struct {
    uint32_t event=0,readUs=0,edgeUs=0,status=0,input=0,conf=0,shortConf=0,driveConf=0;
    uint32_t beforeStatus=0,beforeAgeMs=0,batteryAgeMs=0;
    bool valid=false,pinHigh=false,batteryValid=false,historyReady=false;
    float packV=0,drawA=0,chargeA=0;
    diagnostic::Range before,after;
    uint32_t firstUs=0,lastUs=0;
    unsigned beforeCount=0,afterCount=0;
} postFault;
static unsigned diagnosticDumpIndex=0;
static uint32_t diagnosticDumpEvent=0;
static bool diagnosticDump=false;

static bool diagnosticOutputsOff() {
    return !driverReady && !drive.running && !driverRecovering &&
        !(GPIOB->ODR&GPIO_PIN_5) && !(TIM1->BDTR&TIM_BDTR_MOE);
}
static void captureDriverAfterShutdown() {
    if(!faultRecorder.latched || postFault.event==faultRecorder.event || !diagnosticOutputsOff())return;
    postFault={};postFault.event=faultRecorder.event;postFault.edgeUs=faultRecorder.atUs;
    postFault.beforeStatus=faultEdgeCaptured?faultEdgeGstat:gstat;
    postFault.beforeAgeMs=faultEdgeCaptured?faultEdgeGstatAge:uint32_t(millis()-driverSampleMs);
    // First read is GSTAT, then validate the SPI device identity independently.
    postFault.status=tmcRead(reg::GSTAT);postFault.readUs=micros();
    postFault.input=tmcRead(reg::IOIN);postFault.conf=tmcRead(reg::GCONF);
    postFault.shortConf=tmcRead(reg::SHORT_CONF);postFault.driveConf=tmcRead(reg::DRV_CONF);
    const uint32_t identityAgain=tmcRead(reg::IOIN);
    postFault.valid=(postFault.input>>24)==0x10 && (identityAgain>>24)==0x10 &&
        (postFault.status&~tmcPolicy::ALL_STATUS)==0;
    postFault.pinHigh=(GPIOB->IDR&GPIO_PIN_7)!=0;
    const auto &b=socMonitor.counter.last;
    postFault.batteryAgeMs=millis()-b.at;postFault.batteryValid=socMonitor.counter.fresh(millis());
    postFault.packV=b.packV;postFault.drawA=b.drawA;postFault.chargeA=b.chargeA;
    diagnosticDump=false;diagnosticDumpIndex=0;
}
static void recordDiagnosticSample() {
    diagnostic::Sample s;
    const uint32_t now=micros();s.us=vmReadUs;s.vm=vin;s.vmAdc=uint16_t(vmAdc);
    s.vmValid=adcReady && vmAdc<=4095 && isfinite(vin);
    s.phaseAgeUs=now-currentMeasuredUs;s.phase=phaseA;
    s.phaseValid=currentSampleValid && driverReady && currentCalibrated &&
        s.phaseAgeUs<=2000 && isfinite(phaseA);
    // A fault IRQ during ADC acquisition prevents this record being labeled pre-trip.
    Lock l;s.duty=pwmPeriod?100.0f*float(drive.duty)/pwmPeriod:0;
    if(!driverReady)s.phaseValid=false;
    faultRecorder.push(s);
}
static void finishDiagnosticRanges() {
    if(!faultRecorder.ready() || postFault.event!=faultRecorder.event || postFault.historyReady)return;
    for(unsigned i=0;i<faultRecorder.size();++i) {
        const auto &s=faultRecorder.get(i);
        (i<faultRecorder.count?postFault.before:postFault.after).add(s);
    }
    postFault.beforeCount=faultRecorder.count;postFault.afterCount=faultRecorder.postCount;
    postFault.firstUs=faultRecorder.get(0).us;postFault.lastUs=faultRecorder.get(faultRecorder.size()-1).us;
    postFault.historyReady=true;
}
static const char* diagnosticNumber(char *buf,size_t n,float v,bool valid=true) {
    if(valid && isfinite(v))snprintf(buf,n,"%.4f",v);else snprintf(buf,n,"null");
    return buf;
}
static void printDiagnosticSummary() {
    if(!postFault.event)return;
    finishDiagnosticRanges();
    char a[24],b[24],c[24],d[24],e[24],f[24],g[24],h[24];
    const auto &pre=postFault.before;const auto &post=postFault.after;
    say("{\"type\":\"fault_summary\",\"event\":%lu,\"edge_us\":%lu,\"read_us\":%lu,\"spi_valid\":%u,\"post_gstat\":%lu,\"post_ioin\":%lu,\"post_gconf\":%lu,\"post_shortconf\":%lu,\"post_drvconf\":%lu,\"post_fault_pin\":%u,\"pre_gstat\":%lu,\"pre_gstat_age_ms\":%lu,\"history_ready\":%u,\"history_available\":%u,\"pre_count\":%u,\"post_count\":%u,\"first_us\":%lu,\"last_us\":%lu,\"vm_min\":%s,\"vm_max\":%s,\"phase_peak\":%s,\"phase_samples\":%u,\"post_vm_min\":%s,\"post_vm_max\":%s,\"pack_v\":%s,\"battery_draw_a\":%s,\"charge_a\":%s,\"battery_age_ms\":%lu,\"battery_valid\":%u}\n",
        (unsigned long)postFault.event,(unsigned long)postFault.edgeUs,(unsigned long)postFault.readUs,
        unsigned(postFault.valid),(unsigned long)postFault.status,(unsigned long)postFault.input,
        (unsigned long)postFault.conf,(unsigned long)postFault.shortConf,(unsigned long)postFault.driveConf,
        unsigned(postFault.pinHigh),(unsigned long)postFault.beforeStatus,(unsigned long)postFault.beforeAgeMs,
        unsigned(postFault.historyReady),unsigned(faultRecorder.ready() && postFault.event==faultRecorder.event),
        postFault.beforeCount,postFault.afterCount,(unsigned long)postFault.firstUs,(unsigned long)postFault.lastUs,
        diagnosticNumber(a,sizeof(a),pre.low,pre.vmSamples),diagnosticNumber(b,sizeof(b),pre.high,pre.vmSamples),
        diagnosticNumber(c,sizeof(c),pre.phasePeak,pre.phaseSamples),pre.phaseSamples,
        diagnosticNumber(d,sizeof(d),post.low,post.vmSamples),diagnosticNumber(e,sizeof(e),post.high,post.vmSamples),
        diagnosticNumber(f,sizeof(f),postFault.packV,postFault.batteryValid),
        diagnosticNumber(g,sizeof(g),postFault.drawA,postFault.batteryValid),
        diagnosticNumber(h,sizeof(h),postFault.chargeA,postFault.batteryValid),
        (unsigned long)postFault.batteryAgeMs,unsigned(postFault.batteryValid));
}
static void requestDiagnosticHistory() {
    finishDiagnosticRanges();printDiagnosticSummary();
    if(!faultRecorder.ready() || postFault.event!=faultRecorder.event)return;
    diagnosticDumpIndex=0;diagnosticDumpEvent=postFault.event;diagnosticDump=true;
}
static void serviceDiagnosticHistory() {
    if(!diagnosticDump)return;
    if(!faultRecorder.ready() || diagnosticDumpEvent!=faultRecorder.event) {diagnosticDump=false;return;}
    // Leave room for normal status/ack messages. Never wait for the PC.
    if(!diagnosticOutputsOff() || (txTail+sizeof(tx)-txHead-1)%sizeof(tx)<1800)return;
    if(diagnosticDumpIndex<faultRecorder.size()) {
        const auto &s=faultRecorder.get(diagnosticDumpIndex);char v[24],a[24];
        say("{\"type\":\"fault_sample\",\"event\":%lu,\"index\":%u,\"us\":%lu,\"after\":%u,\"vm\":%s,\"vm_adc\":%u,\"phase\":%s,\"phase_age_us\":%lu,\"duty\":%.3f}\n",
            (unsigned long)diagnosticDumpEvent,diagnosticDumpIndex,(unsigned long)s.us,
            unsigned(diagnosticDumpIndex>=faultRecorder.count),diagnosticNumber(v,sizeof(v),s.vm,s.vmValid),
            unsigned(s.vmAdc),diagnosticNumber(a,sizeof(a),s.phase,s.phaseValid),(unsigned long)s.phaseAgeUs,s.duty);
        ++diagnosticDumpIndex;
    } else {
        say("{\"type\":\"fault_history_end\",\"event\":%lu,\"count\":%u}\n",(unsigned long)diagnosticDumpEvent,diagnosticDumpIndex);
        diagnosticDump=false;
    }
}
