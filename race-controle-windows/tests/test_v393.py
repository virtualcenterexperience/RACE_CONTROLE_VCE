"""Offline regression: 3.9.3 coaching summary never invents measured pace loss."""
import pathlib
import tempfile
import unittest
import sys
import json

ROOT=pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"agent"))
from vce_coaching_summary import build_summary,export_summary


class CoachingSummaryTests(unittest.TestCase):
    def make_lap(self,n,seconds,valid=True):
        return {"lap_number":n,"lap_time_ms":int(seconds*1000),"valid":valid,
                "samples":[{"t":float(i)/50,"lap_pos":float(i)/99,"brake":.15 if i<40 else 0,
                            "throttle":.92 if i>40 else 0,"speed_kmh":100.0} for i in range(100)]}

    def test_only_real_valid_laps_counted(self):
        run={"session_id":"abc123xyz","game":"AC","car":"GT3","track":"Spa",
             "laps":[self.make_lap(1,100),self.make_lap(2,101),self.make_lap(3,102),
                     self.make_lap(4,75,False),{"lap_number":5,"lap_time_ms":None,"samples":[]}]}
        result=build_summary(run)
        self.assertEqual(result["valid_timed_laps"],3)
        self.assertEqual(result["best_lap_s"],100.0)
        self.assertEqual(result["median_lap_s"],101.0)
        self.assertAlmostEqual(result["robust_spread_mad_s"],1.4826)
        self.assertIsNone(result["diagnosis"])
        self.assertEqual(result["channels_coverage"]["steer"],0)
        self.assertFalse(result["automatic_xp"])
        self.assertEqual(result["descriptive_inputs"]["brake_samples_over_10pct"],120)

    def test_sparse_data_not_promoted_to_diagnosis(self):
        result=build_summary({"laps":[self.make_lap(1,90)]})
        self.assertIsNone(result["robust_spread_mad_s"])
        self.assertIsNone(result["diagnosis"])
        self.assertEqual(result["valid_timed_laps"],1)

    def test_local_export_does_not_change_archive(self):
        session={"session_id":"abc123xyz","laps":[self.make_lap(1,90)]}
        with tempfile.TemporaryDirectory() as temp:
            path=pathlib.Path(temp)/"abc123xyz.coaching.json"
            export_summary(session,path)
            saved=json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(saved["schema_version"],"vce-coaching-3.9.3")
            self.assertIsNone(saved["diagnosis"])
            self.assertEqual(session["laps"][0]["lap_time_ms"],90000)


if __name__=="__main__":
    unittest.main()
