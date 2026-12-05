import json
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from diagnostics import parse_diagnostic,describe

GOOD=dict(type='fault_summary',event=1,edge_us=1000,read_us=1200,spi_valid=1,
          post_gstat=0,post_ioin=0x10000000,post_fault_pin=0,pre_gstat=0,
          pre_gstat_age_ms=20,history_ready=1,history_available=1,pre_count=128,
          post_count=32,first_us=0,last_us=3000,phase_samples=5,battery_age_ms=100,
          battery_valid=1,vm_min=35.1,vm_max=36.3,phase_peak=.5,post_vm_min=36.2,
          post_vm_max=36.3,pack_v=50,battery_draw_a=.1,charge_a=0)

class DiagnosticsTests(unittest.TestCase):
    def test_decode_only_valid_fresh_snapshot(self):
        self.assertEqual(parse_diagnostic(json.dumps(GOOD)),GOOD)
        self.assertIn('flags may have cleared',describe(GOOD))
        self.assertIn('SPI read invalid',describe(dict(GOOD,spi_valid=0,post_gstat=8192)))
        self.assertIn('W short-to-GND detection',describe(dict(GOOD,post_gstat=8192)))
    def test_null_measurements_are_not_zero(self):
        d=dict(GOOD,battery_valid=0,pack_v=None,battery_draw_a=None,charge_a=None,phase_peak=None)
        self.assertIsNotNone(parse_diagnostic(json.dumps(d)))
        self.assertIn('unavailable/stale',describe(d))
        self.assertIn('No valid pre-trip',describe(d))
    def test_malformed(self):
        for key in GOOD:
            d=GOOD.copy();del d[key]
            self.assertIsNone(parse_diagnostic(json.dumps(d)),key)
        for d in [dict(GOOD,vm_min=float('nan')),dict(GOOD,spi_valid=3),
                  dict(GOOD,pre_count=10000),dict(GOOD,battery_draw_a=None),dict(GOOD,event=0)]:
            self.assertIsNone(parse_diagnostic(json.dumps(d)))
        for s in ['null','[]','[1]','no','{}']:
            self.assertIsNone(parse_diagnostic(s))

if __name__=='__main__':unittest.main()
