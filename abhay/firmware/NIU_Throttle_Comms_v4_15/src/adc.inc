// Dedicated ADC1 owner: no analogRead() initialization/reset between samples.
// All callers are in the main loop; PWM and FAULT interrupts remain enabled.
static bool adcReady=false;
static void initAdc() {
    const uint32_t pins[]={PC0,PC1,PC2,PC3,PA3,PA6,PA0,PA1,PA2};
    for(auto p:pins)pinMode(p,INPUT_ANALOG);
    __HAL_RCC_ADC1_CLK_ENABLE();
    ADC1->CR2=0;ADC1->CR1=0;
    ADC->CCR=(ADC->CCR&~ADC_CCR_ADCPRE)|ADC_CCR_ADCPRE_0; // APB2 / 4
    ADC1->SMPR1=(3u<<0)|(3u<<3)|(3u<<6)|(3u<<9); // IN10..13: 56 clocks
    ADC1->SMPR2=(3u<<0)|(3u<<3)|(3u<<6)|(3u<<9)|(3u<<18); // IN0..3, IN6: 56 clocks
    ADC1->SQR1=ADC1->SQR2=ADC1->SQR3=0;
    ADC1->SR=0;ADC1->CR2=ADC_CR2_ADON;
    delayMicroseconds(10);
    adcReady=HAL_RCC_GetPCLK2Freq()==84000000u;
}
static int readADC(uint32_t p) {
    unsigned channel;
    if(p==PC0)channel=10;else if(p==PC1)channel=11;
    else if(p==PC2)channel=12;else if(p==PC3)channel=13;
    else if(p==PA3)channel=3;else if(p==PA6)channel=6;
    else if(p==PA0)channel=0;else if(p==PA1)channel=1;else if(p==PA2)channel=2;
    else return -1;
    if(!adcReady)return -1;
    ADC1->SQR3=channel;ADC1->SR=0;
    const uint32_t started=micros();
    ADC1->CR2|=ADC_CR2_SWSTART;
    while(!(ADC1->SR&ADC_SR_EOC)) {
        if(uint32_t(micros()-started)>=20)return -1;
    }
    lastAdcPin=p;return int(ADC1->DR&0xfffu);
}
static sampling::Frame samplingFrame() {
    Lock l;
    return {pwmEpoch,pwmChangedUs,pwmCompare,pwmSector};
}
static bool readQuietCurrent(unsigned phase,int &raw) {
    const uint32_t deadlineStart=micros();
    while(uint32_t(micros()-deadlineStart)<150) {
        if(!driverReady || faultIrq || charging())return false;
        const auto before=samplingFrame();
        const uint32_t started=micros(),count=TIM1->CNT;
        if(!sampling::ready(before,started,count,pwmPeriod))continue;
        raw=readADC(pin::CURRENT[phase]);
        const uint32_t ended=TIM1->CNT,elapsed=uint32_t(micros()-started);
        const auto after=samplingFrame();
        if(raw<0)return false;
        if(sampling::accept(before,after,count,ended,elapsed,pwmPeriod))return true;
        ++currentRejected;
    }
    ++currentMissed;return false;
}
