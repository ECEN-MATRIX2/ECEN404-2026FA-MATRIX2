import sys
from pathlib import Path
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from transport import valid_command
from transport import parse_status
from test_gui import GOOD
import json
class SocCommands(unittest.TestCase):
    def test_soc_status_requires_finite_sensor_fields(self):
        d=dict(GOOD,revision='4.4',pack_v=47,battery_draw_a=.1,charge_a=0,charger_v=0,
            net_ah=0,soc_capacity_ah=7.6,soc_seeded=0,soc_continuous=1,soc_voltage_seed=0,
            soc_sensors_ok=1,soc_failed_address=0,driver_init_failure=0,gstat_age_ms=10,soc_error='ok')
        for revision in ('4.4', '4.7', '4.8', '4.9', '4.10', '4.11'):
            with self.subTest(revision=revision):
                status=dict(d,revision=revision)
                if revision in ('4.9','4.10','4.11'):
                    status.update(roll_on='waiting_throttle',match_pct=65,engage_limit_pct=45,roll_pair_v=23.2,matched_starts=1)
                    self.assertIsNone(parse_status(json.dumps(dict(status,match_pct=None))))
                if revision in ('4.10','4.11'):
                    status.update(throttle_idle_v=.49,idle_ms=500)
                    self.assertIsNone(parse_status(json.dumps(dict(status,throttle_idle_v=None))))
                    self.assertIsNone(parse_status(json.dumps(dict(status,idle_ms=501))))
                self.assertEqual(parse_status(json.dumps(status)),status)
                self.assertIsNone(parse_status(json.dumps(dict(status,pack_v=float('nan')))))
                del status['charge_a']
                self.assertIsNone(parse_status(json.dumps(status)))
    def test_valid(self):
        for s in ['soc seed 7.6 50','soc seed 7.800 0','soc seed 10 100','soc estimate 7.6']:
            self.assertTrue(valid_command(s),s)
    def test_invalid(self):
        for s in ['soc seed nan 50','soc seed 0 50','soc seed 10 101','soc seed 10 -1',
                  'soc seed 7.6 50\nstart','soc estimate 7.6 50','soc seed 7.6','soc estimate 200']:
            self.assertFalse(valid_command(s),s)
