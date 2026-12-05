"""Summarize an RTT log without touching hardware or assuming missing samples."""
import argparse
import json
from pathlib import Path
from diagnostics import parse_diagnostic,describe

def summarize(path):
    statuses=[];events={}
    for line in Path(path).read_text(errors='replace').splitlines():
        start=line.find('{')
        if start<0:continue
        try:d=json.loads(line[start:])
        except ValueError:continue
        if d.get('revision'):
            statuses.append(d)
        elif d.get('type','').startswith('fault_'):
            key=d.get('event');e=events.setdefault(key,{'samples':{},'end':None,'summary':None})
            if d['type']=='fault_summary' and parse_diagnostic(line[start:]):e['summary']=d
            elif d['type']=='fault_sample':e['samples'][d['index']]=d
            elif d['type']=='fault_history_end':e['end']=d['count']
    if statuses:
        last=statuses[-1]
        print(f"Latest: v{last['revision']} {last['state']}, {last['fault']}; VM {last['vm']:.2f} V, throttle {last['throttle']:.3f} V")
        print(f"Status samples: {len(statuses)}; VM range {min(s['vm'] for s in statuses):.2f}-{max(s['vm'] for s in statuses):.2f} V")
        print(f"Battery sensors: {last.get('soc_error','unavailable')} (fresh={last.get('soc_sensors_ok',0)})")
    for event,e in events.items():
        if e['summary']:print(describe(e['summary']))
        expected=e['end']
        complete=expected is not None and set(e['samples'])==set(range(expected))
        print(f"Event {event}: {len(e['samples'])} history rows, end count {expected}, complete={complete}")
        if complete and expected>1:
            samples=[e['samples'][i] for i in range(expected)]
            gaps=[(b['us']-a['us'])&0xffffffff for a,b in zip(samples,samples[1:])]
            print(f"Actual history spacing: {min(gaps)}-{max(gaps)} us; fast transients may be missed.")

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('log');summarize(p.parse_args().log)
