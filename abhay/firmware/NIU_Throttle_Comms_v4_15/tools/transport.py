"""Local ST-Link RTT transport. Attaches without reset/halt or motor commands."""
from datetime import datetime
from pathlib import Path
import json
import math
import os
import queue
import re
import socket
import subprocess
import threading
import time
from diagnostics import parse_diagnostic

ROOT = Path(__file__).resolve().parents[1]
PKG = Path.home() / '.platformio/packages/tool-openocd'
PORT = 9090
COMMANDS = {'start', 'stop', 'reset', 'fullclear', 'status', 'ping', 'diagnostics'}

def valid_command(command):
    if command in COMMANDS:
        return True
    match=re.fullmatch(r'soc (seed|estimate) ([0-9]+(?:\.[0-9]+)?)(?: ([0-9]+(?:\.[0-9]+)?))?', command)
    if not match:
        return False
    kind,capacity,percent=match.groups()
    return 1<=float(capacity)<=100 and ((kind=='estimate' and percent is None) or
        (kind=='seed' and percent is not None and 0<=float(percent)<=100))


def parse_status(line):
    """Reject malformed/foreign records instead of displaying invented zeros."""
    try:
        data = json.loads(line)
        if data['revision'] not in {'4.3','4.4','4.5','4.6','4.7','4.8','4.9','4.10','4.11','4.12','4.13','4.14','4.15'} or not isinstance(data['fault'], str):
            return None
        if data['state'] not in {'WAIT_VM','WAIT_SENSORS','WAIT_STILL','WAIT_IDLE',
                                 'WAIT_TORQUE','READY','DRIVING','COASTING','STOPPED','CHARGE','FAULT'}:
            return None
        for key in ('ms','requested','armed','idle','throttle','target','reference',
                    'speed','vm','current','pcb','duty','soc','hall','gstat'):
            if not isinstance(data[key], (int, float)) or not math.isfinite(data[key]):
                return None
        optional=('fault_vm','fault_current','fault_duty')
        if any(key in data for key in optional):
            if any(not isinstance(data.get(key),(int,float)) or not math.isfinite(data[key]) for key in optional):
                return None
        if data['revision'] in {'4.4','4.5','4.6','4.7','4.8','4.9','4.10','4.11','4.12','4.13','4.14','4.15'}:
            for key in ('pack_v','battery_draw_a','charge_a','charger_v','net_ah','soc_capacity_ah',
                        'soc_seeded','soc_continuous','soc_voltage_seed','soc_sensors_ok',
                        'soc_failed_address','driver_init_failure','gstat_age_ms'):
                if not isinstance(data.get(key),(int,float)) or not math.isfinite(data[key]):
                    return None
            if not isinstance(data.get('soc_error'),str):
                return None
            if 'charging' in data and data['charging'] not in (0,1):
                return None
        if data['revision'] in {'4.9','4.10','4.11','4.12','4.13','4.14','4.15'}:
            if data.get('roll_on') not in ('idle','standing','matched','waiting_hall',
                                           'waiting_voltage','waiting_throttle'):
                return None
            for key in ('match_pct','engage_limit_pct','roll_pair_v','matched_starts'):
                if not isinstance(data.get(key),(int,float)) or not math.isfinite(data[key]):
                    return None
        if data['revision'] in {'4.10','4.11','4.12','4.13','4.14','4.15'}:
            for key in ('throttle_idle_v','idle_ms'):
                if not isinstance(data.get(key),(int,float)) or not math.isfinite(data[key]):
                    return None
            if not 0<=data['idle_ms']<=500:
                return None
        return data
    except (ValueError, KeyError, TypeError):
        return None


class Link:
    def __init__(self):
        self.events = queue.Queue()
        self.commands = queue.Queue()
        self.cancel = threading.Event()
        self.thread = None

    def connect(self):
        if self.thread and self.thread.is_alive():
            return False
        self.cancel.clear()
        self.commands = queue.Queue()
        self.thread = threading.Thread(target=self._worker, daemon=True)
        self.thread.start()
        return True

    def send(self, command):
        if not valid_command(command):
            raise ValueError('Unknown motor command')
        if not self.thread or not self.thread.is_alive():
            return False
        # Stop must not sit behind queued requests or a stale Enable.
        if command == 'stop':
            while True:
                try: self.commands.get_nowait()
                except queue.Empty: break
        self.commands.put(command)
        return True

    def disconnect(self):
        # Intentionally no stop/reset: MCU operation is independent of this GUI.
        self.cancel.set()

    def _worker(self):
        process = connection = log = capture = None
        try:
            # Never attach to an unrelated/stale server that may own another board.
            probe = socket.socket()
            try:
                probe.bind(('127.0.0.1', PORT))
            except OSError:
                raise RuntimeError('Port 9090 is busy. Close the other NIU console/OpenOCD first.')
            finally:
                probe.close()
            (ROOT / 'logs').mkdir(exist_ok=True)
            stamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            log_path = ROOT / 'logs' / (stamp + '_gui_openocd.txt')
            log = log_path.open('w', encoding='utf-8')
            capture = (ROOT / 'logs' / (stamp + '_gui.txt')).open('w', encoding='utf-8')
            args = [str(PKG/'bin/openocd.exe'), '-s', str(PKG/'openocd/scripts'),
                    '-f', str(ROOT/'tools/stlink_board.cfg'), '-f', str(ROOT/'tools/rtt.cfg')]
            self.events.put(('message', 'Connecting to ST-Link...'))
            process = subprocess.Popen(args, stdout=log, stderr=subprocess.STDOUT,
                                       creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            deadline = time.monotonic() + 12
            while not self.cancel.is_set():
                if process.poll() is not None:
                    raise RuntimeError(f'ST-Link connection failed. Check MCU power, SWD, GND and reset. Log: {log_path}')
                try:
                    connection = socket.create_connection(('127.0.0.1', PORT), timeout=.25)
                    break
                except OSError:
                    if time.monotonic() > deadline:
                        raise TimeoutError(f'No RTT connection. Log: {log_path}')
                    self.cancel.wait(.1)
            if connection is None: return
            connection.settimeout(.1)
            buffer = ''
            synced = False
            hello = 'hello ' + os.urandom(8).hex()
            last_query = 0
            last_status = time.monotonic()
            warned = False
            history_requested = None
            while not self.cancel.is_set():
                now = time.monotonic()
                if now-last_query >= 1:
                    # A fresh nonce marks the end of old buffered target text, not
                    # a motor heartbeat and has no control side effects.
                    connection.sendall(((hello+'\n' if not synced else '')+'status\n').encode('ascii'))
                    last_query = now
                if synced:
                    try:
                        command = self.commands.get_nowait()
                        connection.sendall((command+'\n').encode('ascii'))
                        self.events.put(('message', f'Sent {command}; awaiting board response.'))
                    except queue.Empty:
                        pass
                try:
                    raw = connection.recv(8192)
                    if not raw: raise ConnectionError('ST-Link RTT disconnected.')
                    buffer += raw.decode('ascii', errors='replace')
                except socket.timeout:
                    pass
                while '\n' in buffer:
                    line,buffer = buffer.split('\n',1)
                    line = line.strip()
                    capture.write(datetime.now().isoformat(timespec='milliseconds')+' '+line+'\n')
                    if line == hello:
                        synced = True
                        continue
                    if not synced: continue
                    data = parse_status(line)
                    if data:
                        last_status = time.monotonic();warned = False
                        self.events.put(('status', data))
                    elif (diagnostic := parse_diagnostic(line)) is not None:
                        self.events.put(('diagnostic', diagnostic))
                        key=(diagnostic['event'],diagnostic['edge_us'])
                        if diagnostic['history_available'] and key != history_requested:
                            # Read-only replay; never reset, clear or enable on a fault.
                            connection.sendall(b'diagnostics\n');history_requested=key
                    elif line and not line.startswith('{'):
                        self.events.put(('message', line))
                if len(buffer)>8192: buffer=''
                capture.flush()
                if time.monotonic()-last_status>2 and not warned:
                    warned=True
                    self.events.put(('stale', 'No fresh telemetry. The motor may still be running.'))
                if time.monotonic()-last_status>12:
                    raise TimeoutError('No telemetry. Check firmware version and ST-Link; motor state is unknown.')
        except Exception as exc:
            self.events.put(('error', str(exc)))
        finally:
            if connection: connection.close()
            if process and process.poll() is None:
                process.terminate()
                try: process.wait(timeout=3)
                except subprocess.TimeoutExpired: process.kill();process.wait()
            if log: log.close()
            if capture: capture.close()
            self.events.put(('disconnected', 'GUI disconnected. This does not stop the standalone motor.'))
