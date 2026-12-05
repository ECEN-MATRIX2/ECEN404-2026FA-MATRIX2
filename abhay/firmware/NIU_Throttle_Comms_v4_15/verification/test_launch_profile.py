"""Offline checks only. No probe, serial device, reset, or motor commands."""
from pathlib import Path
import subprocess,os,sys,re
root=Path(__file__).resolve().parents[1]
compiler=Path(os.environ.get('CXX', 'g++'))
env=os.environ.copy();env['PATH']=str(compiler.parent)+os.pathsep+env.get('PATH','')
logs=[]
def run(args):
    r=subprocess.run([str(x) for x in args],capture_output=True,text=True,env=env)
    text=r.stdout+r.stderr;print(text);logs.append(text)
    (root/'verification/results.txt').write_text('\n'.join(logs))
    if r.returncode:raise SystemExit(r.returncode)
def function(source,name):
    m=re.search(r'^(?:static )?[\w:<>&* ]+\b'+re.escape(name)+r'\(',source,re.M)
    assert m,name
    end=source.index('{',m.end())+1;level=1
    while level:
        level+=(source[end]=='{')-(source[end]=='}');end+=1
    return source[m.start():end]
main=(root/'src/main.cpp').read_text();hw=(root/'src/hardware.inc').read_text()
(root/'verification/remote_functions.generated.h').write_text('\n'.join(function(main,n) for n in ('requestThrottleEnable','enableThrottleRequest','handleRemoteCommand')))
(root/'verification/pwm_functions.generated.h').write_text('\n'.join(function(hw,n) for n in ('phasesOff','killHardware','phaseSector')))
(root/'verification/recovery_functions.generated.h').write_text(function(hw,'clearDriverProtection')+'\n'+function(main,'clearFaultRequest'))
adc=(root/'src/adc.inc').read_text()
(root/'verification/sampling_functions.generated.h').write_text(function(adc,'samplingFrame')+'\n'+function(adc,'readQuietCurrent'))
(root/'verification/current_functions.generated.h').write_text(function(main,'currentControl')+'\n'+function(main,'serviceCurrentControl'))
(root/'verification/full_clear.generated.h').write_text('\n'.join(function(main,n) for n in ('recoveryTick','recoveryConditions','recoveryWait','fullClearRequest')))
(root/'verification/engage_functions.generated.h').write_text('\n'.join(function(main,n) for n in ('coast','tryEngage','serviceThrottle')))
(root/'verification/boot_functions.generated.h').write_text('\n'.join(function(main,n) for n in ('startVoltage','stationary','readySensors','prepareAtIdle','serviceThrottle','stateCode')))

for name in ['test_flying_start','test_driver_policy','test_startup_slew','test_pwm','test_current_sampling']:
    run([compiler,'-std=c++17','-I',root/'include','-I',root/'verification',root/f'tests/{name}.cpp','-o',root/f'verification/{name}.exe'])
    run([root/f'verification/{name}.exe'])
print('PASS standing 5%, foldback, release, rolling capture, fault refusal, PWM and current sampling')
