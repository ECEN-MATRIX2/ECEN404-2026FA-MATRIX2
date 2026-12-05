"""Read-only diagnostic packet validation and display, no motor actions."""
import json
import math

BITS = {0: 'driver reset', 1: 'temperature warning', 2: 'overtemperature shutdown',
        3: 'charge-pump undervoltage', 4: 'U short-detector event',
        5: 'U short-to-GND detection', 6: 'U short-to-VS detection',
        8: 'V short-detector event', 9: 'V short-to-GND detection',
        10: 'V short-to-VS detection', 12: 'W short-detector event',
        13: 'W short-to-GND detection', 14: 'W short-to-VS detection'}

def parse_diagnostic(line):
    try:
        d = json.loads(line)
        if d.get('type') != 'fault_summary':
            return None
        for k in ('event','edge_us','read_us','spi_valid','post_gstat','post_ioin',
                  'post_fault_pin','pre_gstat','pre_gstat_age_ms','history_ready',
                  'history_available','pre_count','post_count','first_us','last_us',
                  'phase_samples','battery_age_ms','battery_valid'):
            if type(d.get(k)) is not int or not 0 <= d[k] <= 0xffffffff:
                return None
        for k in ('spi_valid','post_fault_pin','history_ready','history_available','battery_valid'):
            if d[k] not in (0, 1): return None
        if not d['event'] or d['pre_count'] > 128 or d['post_count'] > 32:
            return None
        for k in ('vm_min','vm_max','phase_peak','post_vm_min','post_vm_max',
                  'pack_v','battery_draw_a','charge_a'):
            if k not in d or (d[k] is not None and
                (type(d[k]) not in (float,int) or not math.isfinite(d[k]))):
                return None
        if d['battery_valid'] and any(d[k] is None for k in ('pack_v','battery_draw_a','charge_a')):
            return None
        return d
    except (ValueError, TypeError, AttributeError):
        return None

def describe(d):
    if not d['spi_valid']:
        status = 'SPI read invalid; driver cause unknown'
    elif d['post_gstat'] == 0:
        status = 'GSTAT 0 after shutdown; flags may have cleared'
    else:
        reasons = ', '.join(label for bit,label in BITS.items() if d['post_gstat'] & (1 << bit))
        status = f"GSTAT 0x{d['post_gstat']:04X} after shutdown: {reasons or 'unknown flags'}"
    text = f"Capture #{d['event']}: {status}."
    if d['history_ready']:
        if d['vm_min'] is not None and d['vm_max'] is not None:
            text += f" Pre-trip VM {d['vm_min']:.2f}-{d['vm_max']:.2f} V."
        text += (f" Sampled phase peak {d['phase_peak']:.2f} A." if d['phase_peak'] is not None
                 else ' No valid pre-trip phase-current samples.')
    else:
        text += ' Capturing voltage history...'
    if d['battery_valid']:
        text += f" Battery {d['pack_v']:.2f} V / {d['battery_draw_a']:.3f} A (sample age {d['battery_age_ms']} ms)."
    else:
        text += ' Battery sensor unavailable/stale.'
    return text
