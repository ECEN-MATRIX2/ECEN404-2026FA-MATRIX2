"""NIU standalone throttle dashboard. Run with Python + Tkinter; no pip packages."""
import argparse
import queue
import time
import tkinter as tk
from tkinter import ttk, messagebox
from transport import Link
from diagnostics import describe


class Dashboard:
    def __init__(self, root, demo=False):
        self.root=root;self.link=Link();self.last_status=0;self.connected=False
        self.demo=demo;self.stopping=False;self.previous_fault='none'
        root.title('NIU Motor Control | v4.15 bench');root.geometry('1100x990');root.minsize(1000,930)
        self.last_diagnostic=None
        root.configure(bg='#eef2f6')
        style=ttk.Style();style.theme_use('clam')
        style.configure('TButton',font=('Segoe UI',11),padding=(16,10))
        style.configure('Stop.TButton',background='#b42332',foreground='white',font=('Segoe UI',12,'bold'))
        style.map('Stop.TButton',background=[('active','#8b1a26')])
        header=tk.Frame(root,bg='#12283f',padx=24,pady=12);header.pack(fill='x')
        tk.Label(header,text='NIU  /  MOTOR CONTROL',fg='white',bg='#12283f',font=('Segoe UI',20,'bold')).pack(anchor='w')
        tk.Label(header,text='Current throttle  |  36 V bench  |  0-3 A request',fg='#c6d4e3',bg='#12283f',font=('Segoe UI',11)).pack(anchor='w',pady=(4,0))
        body=tk.Frame(root,bg='#eef2f6',padx=24,pady=12);body.pack(fill='both',expand=True)
        top=tk.Frame(body,bg='#eef2f6');top.pack(fill='x')
        self.connection=tk.StringVar(value='Disconnected - motor state unknown')
        tk.Label(top,textvariable=self.connection,bg='#eef2f6',fg='#334155',font=('Segoe UI',11),wraplength=680,justify='left').pack(side='left')
        self.connect_button=ttk.Button(top,text='Connect ST-Link',command=self.connect);self.connect_button.pack(side='right')
        self.state=tk.StringVar(value='NO LIVE DATA')
        tk.Label(body,textvariable=self.state,bg='#eef2f6',fg='#12283f',font=('Segoe UI',22,'bold')).pack(anchor='w',pady=(12,4))
        self.detail=tk.StringVar(value='Connect to read the board. Connecting does not start, stop or reset it.')
        tk.Label(body,textvariable=self.detail,bg='#eef2f6',fg='#475569',font=('Segoe UI',11),wraplength=890,justify='left').pack(anchor='w')
        grid=tk.Frame(body,bg='#eef2f6');grid.pack(fill='x',pady=12)
        self.values={}
        cards=[('speed','SPEED','mph'),('target','CURRENT REQUEST','A'),('throttle','THROTTLE INPUT','V'),('mode','OPERATING MODE',''),
               ('vm','VM BUS','V'),('current','PHASE CURRENT SAMPLE','A'),('pcb','PCB TEMPERATURE','C'),('duty','PWM DUTY','%'),
               ('soc','BATTERY SOC','%'),('pack_v','BATTERY VOLTAGE','V'),('battery_draw_a','BATTERY DRAW','A'),('charge_a','CHARGE CURRENT','A')]
        for i,(key,label,unit) in enumerate(cards):
            col=i%4;row=i//4;grid.columnconfigure(col,weight=1,uniform='metrics')
            card=tk.Frame(grid,bg='white',padx=16,pady=10,highlightbackground='#dce3eb',highlightthickness=1)
            card.grid(row=row,column=col,sticky='nsew',padx=(0,10 if col<3 else 0),pady=(0,10))
            tk.Label(card,text=label,bg='white',fg='#64748b',font=('Segoe UI',9,'bold')).pack(anchor='w')
            var=tk.StringVar(value='-- '+unit);self.values[key]=(var,unit)
            tk.Label(card,textvariable=var,bg='white',fg='#12283f',font=('Segoe UI',22,'bold')).pack(anchor='w')
        self.extra=tk.StringVar(value='Net battery current: --    Charger voltage: --    Reference: --    Hall: --')
        tk.Label(body,textvariable=self.extra,bg='#eef2f6',fg='#475569',font=('Segoe UI',10)).pack(anchor='w')
        actions=tk.Frame(body,bg='#eef2f6');actions.pack(fill='x',pady=(12,12))
        self.enable=ttk.Button(actions,text='Enable throttle',command=lambda:self.send('start'));self.enable.pack(side='left')
        self.stop=ttk.Button(actions,text='STOP MOTOR',style='Stop.TButton',command=lambda:self.send('stop'));self.stop.pack(side='left',padx=10)
        self.clear=ttk.Button(actions,text='Clear fault',command=lambda:self.send('reset'));self.clear.pack(side='left')
        self.full_clear=ttk.Button(actions,text='Full clear driver',command=lambda:self.send('fullclear'));self.full_clear.pack(side='left',padx=10)
        self.fault=tk.StringVar(value='Fault: no live reading')
        tk.Label(body,textvariable=self.fault,bg='#fff0ed',fg='#9e2929',font=('Segoe UI',11,'bold'),padx=12,pady=10,anchor='w',wraplength=860).pack(fill='x')
        self.diagnostic=tk.StringVar(value='Fault capture ready. VM and current history are recorded automatically.')
        tk.Label(body,textvariable=self.diagnostic,bg='#eef2f6',fg='#475569',font=('Segoe UI',10),wraplength=1000,justify='left').pack(anchor='w',pady=(6,0))
        tk.Label(body,text='0-1.00 V = zero request  |  Standstill launch assist up to 1 A  |  2.34 V = 3 A  |  Return to idle before Enable.\nStop removes drive; the wheel coasts. Disconnecting the GUI does NOT stop the motor.',
                 bg='#eef2f6',fg='#475569',font=('Segoe UI',10),justify='left').pack(anchor='w',pady=(12,10))
        self.soc_detail=tk.StringVar(value='SOC starts automatically from battery voltage, then tracks charge in/out. Waiting for sensors.')
        tk.Label(body,textvariable=self.soc_detail,bg='#eef2f6',fg='#475569',wraplength=1000,justify='left').pack(anchor='w')
        self.log=tk.Text(body,height=5,bg='#12283f',fg='#e1eaf3',font=('Consolas',9),relief='flat',padx=10,pady=8,state='disabled')
        self.log.pack(fill='both',expand=True)
        root.protocol('WM_DELETE_WINDOW',self.close)
        self.controls(False)
        if demo: root.after(100,self.demo_status)
        root.after(100,self.poll)

    def controls(self,live):
        for button in (self.enable,self.stop,self.clear,self.full_clear):button.configure(state='normal' if live and not self.demo else 'disabled')

    def record(self,text):
        self.log.configure(state='normal');self.log.insert('end',time.strftime('%H:%M:%S')+'  '+text+'\n')
        if int(self.log.index('end-1c').split('.')[0])>200:self.log.delete('1.0','20.0')
        self.log.see('end');self.log.configure(state='disabled')

    def connect(self):
        if self.demo:return
        if self.link.thread and self.link.thread.is_alive():
            self.link.disconnect();return
        self.last_status=0;self.controls(False);self.connection.set('Connecting...')
        self.connect_button.configure(state='disabled')
        self.link.connect()

    def send(self,command):
        if not self.connected or time.monotonic()-self.last_status>2:
            self.record('No fresh connection. Use the physical VM shutoff if needed.');return
        if self.link.send(command):
            if command=='stop':self.stopping=True;self.detail.set('STOP requested - waiting for board confirmation.')
            self.record(command.upper()+' requested')

    def update(self,data):
        self.last_status=time.monotonic();self.connected=True
        self.connection.set('DEMO PREVIEW - no hardware connection' if self.demo else 'ST-Link connected | live v'+data['revision'])
        self.connect_button.configure(text='Disconnect',state='disabled' if self.demo else 'normal')
        self.controls(True);self.state.set(data['state'].replace('_',' '))
        details={
            'WAIT_TORQUE':'Low request could not sustain motion. Increase throttle or return to idle before retrying.',
            'WAIT_VM':'Waiting for 34-38 V to arm. Keep throttle at idle.',
            'WAIT_IDLE':'Release throttle for 0.5 seconds.',
            'WAIT_STILL':'Waiting for wheel to stop before current-zero calibration.',
            'WAIT_SENSORS':'Waiting for valid Hall, PCB temperature and charge-release checks.',
            'READY':'Ready. Raise the external throttle to run; returning to idle will keep it ready.',
            'DRIVING':'Throttle control active. No PC heartbeat or session time limit.',
            'COASTING':'Drive reduced/off while the wheel slows. Throttle control remains enabled.',
            'STOPPED':'Drive inhibited. Return to idle, then press Enable throttle.',
            'CHARGE':'Charge input is active. Motor disabled; idle required after charge mode.',
            'FAULT':'Drive disabled. Correct the cause, return to idle, then Clear fault and Enable.'}
        detail=details.get(data['state'],'Unknown state')
        if data['state']=='WAIT_IDLE':
            idle_max=1.00 if data['revision'] in {'4.11','4.12','4.13','4.14','4.15'} else .58
            detail=f"Waiting for released throttle: raw {data['throttle']:.3f} V; idle range 0.35-{idle_max:.2f} V."
            if 'throttle_idle_v' in data:
                detail+=f" Filtered {data['throttle_idle_v']:.3f} V; qualification {int(data['idle_ms'])}/500 ms."
            if data['requested']:
                detail+=' Startup is already requested; no Enable click is needed.'
        if data['state'] in ('READY','COASTING','DRIVING'):
            roll=data.get('roll_on')
            if roll=='waiting_throttle':
                detail=f"Coasting. Wheel needs {data['match_pct']:.1f}% duty to rejoin. Throttle allows {data['engage_limit_pct']:.1f}%."
            elif roll=='waiting_hall':
                detail="Coasting. Waiting for consistent forward Hall transitions or a stationary wheel."
            elif roll=='waiting_voltage':
                detail="Coasting. Waiting for valid bus, current and phase-voltage readings."
                if data.get('roll_pair_v',-1)>=0:
                    detail+=f" Phase pair {data['roll_pair_v']:.1f} V, Hall estimate {data['vm']*data['match_pct']/100:.1f} V."
            elif roll=='matched' and data['state']=='DRIVING':
                detail=f"Current control active. Last rolling engagement started at {data['match_pct']:.1f}% duty."
        self.detail.set(detail)
        fault_text='Fault: '+data['fault']
        if data['fault']!='none' and data.get('fault_vm',-1)>=0:
            fault_text+=f" | At trip: {data['fault_vm']:.2f} V, {data['fault_current']:.2f} A, {data['fault_duty']:.1f}% duty"
        if data.get('driver_init_failure'):
            reasons={1:'SPI identity',2:'GCONF readback',3:'protection status',4:'short protection configuration',5:'FAULT pin high'}
            fault_text+=' | Init: '+reasons.get(data['driver_init_failure'],'unknown')
        if data.get('driver_clear_failure'):
            reasons={1:'GCONF readback failed',2:'protection still latched',3:'gate inputs/enable mismatch',4:'FAULT pin still high',5:'SPI identity failed',6:'recovery conditions changed',7:'SHORT_CONF readback failed',8:'DRV_CONF readback failed'}
            fault_text+=' | Clear: '+reasons.get(data['driver_clear_failure'],'unknown')
        phase=data.get('fault_current_phase',-1)
        if data['fault']!='none' and phase in (0,1,2):
            fault_text+=f" | Phase {'UVW'[phase]}, request {data.get('fault_current_request',0):.2f} A, ADC {data.get('fault_current_raw')} (zero {data.get('fault_current_zero')})"
        if data['fault']!='none':
            fault_text+=f" | GSTAT 0x{int(data['gstat']):04X} (age {int(data.get('gstat_age_ms',0))} ms)"
        self.fault.set(fault_text)
        if data['fault']!=self.previous_fault:
            self.record(fault_text);self.previous_fault=data['fault']
        for key,(var,unit) in self.values.items():
            if key=='mode':
                var.set(('CHARGE' if data['charging'] else 'DRIVE') if data.get('charging') in (0,1) else 'UNKNOWN')
                continue
            val=data.get(key)
            valid=val is not None and not (key=='pcb' and val==-999)
            if key in {'pack_v','battery_draw_a','charge_a'}:valid=valid and bool(data.get('soc_sensors_ok'))
            if key=='soc':valid=valid and val>=0
            var.set((f'{val:.1f} {unit}'+(' (held)' if not data.get('soc_sensors_ok') else '') if key=='soc' else f'{val:.3f} {unit}') if valid else '-- '+unit)
        net=f"{data.get('battery_draw_a',0)-data.get('charge_a',0):+.3f} A (+ discharge)" if data.get('soc_sensors_ok') else '--'
        charger=f"{data.get('charger_v',0):.2f} V" if data.get('soc_sensors_ok') else '--'
        self.extra.set(f"Net battery current: {net}    Charger voltage: {charger}    Reference: {data['reference']:.2f} A    Hall: {data['hall']:03b}")
        if data.get('revision') in {'4.4','4.5','4.6','4.7','4.8','4.9','4.10','4.11','4.12','4.13','4.14','4.15'}:
            if not data.get('soc_seeded'):
                state='waiting for first valid battery reading'
            elif not data.get('soc_sensors_ok'):
                state='last estimate held; waiting for sensors to reconnect'
            elif not data.get('soc_continuous'):
                state='counting resumed; missed sensor intervals were not counted'
            else:
                state='voltage-initialized estimate + current counting' if data.get('soc_voltage_seed') else 'manual starting estimate + current counting'
            if data['revision'] in {'4.13','4.14','4.15'} and data.get('soc_voltage_seed') and data.get('soc_sensors_ok'):
                state += ' | voltage checked at stable idle'
            self.soc_detail.set(f"SOC: {state}. Sensors: {data.get('soc_error','unknown')} | Net charge: {data.get('net_ah',0):+.6f} Ah | "
                f"Capacity: {data.get('soc_capacity_ah',0):.3f} Ah. Automatic after each MCU restart; estimate, not calibrated accuracy.")
        else:
            self.soc_detail.set('Old firmware: battery percentage is the bench demo estimate.')
        if self.stopping and data['state']=='STOPPED' and data['duty']==0 and not data['armed']:
            self.stopping=False;self.record('STOP confirmed by board. Wheel may still coast.')

    def poll(self):
        try:
            while True:
                kind,value=self.link.events.get_nowait()
                if kind=='status':self.update(value)
                elif kind=='diagnostic':
                    text=describe(value);self.diagnostic.set(text)
                    key=(value['event'],value['edge_us'],value['history_ready'])
                    if key != self.last_diagnostic:
                        self.record(text);self.last_diagnostic=key
                else:
                    self.record(value)
                    if kind in {'error','stale','disconnected'}:
                        self.connected=False;self.controls(False);self.connection.set(value)
                        self.values['mode'][0].set('UNKNOWN')
                        self.state.set('NO LIVE DATA');self.detail.set('Motor state unknown. GUI disconnect does not stop standalone operation.')
                    if kind=='disconnected':self.connect_button.configure(text='Connect ST-Link',state='normal')
        except queue.Empty:pass
        if self.connected and not self.demo and time.monotonic()-self.last_status>2:
            self.connected=False;self.controls(False);self.state.set('STALE DATA')
            self.values['mode'][0].set('UNKNOWN')
            self.connection.set('No fresh readings - motor may still be running')
        self.root.after(100,self.poll)

    def close(self):
        if not self.demo and not messagebox.askokcancel('Close dashboard','Closing does NOT stop the motor.\nUse STOP MOTOR first if you want to stop.\n\nClose the dashboard?'):
            return
        self.link.disconnect()
        self.connect_button.configure(state='disabled');self.controls(False)
        self.root.after(100,self.finish_close)

    def finish_close(self):
        if self.link.thread and self.link.thread.is_alive():
            self.root.after(100,self.finish_close)
        else:self.root.destroy()

    def demo_status(self):
        self.update(dict(revision='4.4',state='READY',fault='none',throttle=.5,target=0,
            speed=0,vm=36,current=0,pcb=27.2,duty=0,soc=50,hall=6,reference=0,armed=1,pack_v=47.1,battery_draw_a=.08,charge_a=0,charger_v=0,charging=0,soc_sensors_ok=1,soc_seeded=1,soc_continuous=1,soc_error='ok',soc_capacity_ah=7.6))
        self.record('Preview only. No ST-Link, motor or firmware commands.')


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--demo',action='store_true')
    parser.add_argument('--connect',action='store_true',help='Connect to live telemetry at launch; never enables the motor')
    parser.add_argument('--screenshot',help='Save a demo preview PNG and exit (Pillow required)')
    args=parser.parse_args()
    if args.screenshot and not args.demo:parser.error('--screenshot requires --demo')
    # Keep Tk coordinates and screenshot pixels consistent on scaled Windows displays.
    import ctypes
    try:ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except (AttributeError,OSError):pass
    root=tk.Tk();root.tk.call('tk','scaling',1.33);app=Dashboard(root,args.demo)
    if args.connect and not args.demo:root.after(100,app.connect)
    if args.screenshot:
        def capture():
            from PIL import ImageGrab
            root.update()
            ImageGrab.grab(window=int(root.frame(),16)).save(args.screenshot)
            root.destroy()
        root.after(1200,capture)
    root.mainloop()
