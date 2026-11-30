"""Offline security and correctness for local RaceRoom Daily detection."""
import json
import pathlib
import tempfile
import time
import unittest
import sys
ROOT=pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"agent"))
from vce_daily_results import local_position,inspect_raceroom_result,scan_vce_completed_sessions,queue_root
from vce_local_archive import archive_root


class DailyDetectionTests(unittest.TestCase):
    def test_exact_pilot_match_only(self):
        data={"results":[{"driverName":"Alice Racer","position":3},
                         {"driverName":"Bob Racer","position":1}]}
        self.assertEqual(local_position(data,"Alice Racer"),3)
        self.assertIsNone(local_position(data,"Alice"))
        self.assertIsNone(local_position(data,"Charlie"))

    def test_no_published_lfm_result_without_official_source(self):
        with tempfile.TemporaryDirectory() as folder:
            p=pathlib.Path(folder)/"2026_11_30_Race1.txt"
            p.write_text(json.dumps({"results":[{"driverName":"Alice Racer","position":2}]}),encoding="utf-8")
            old=time.time()-15
            import os
            os.utime(p,(old,old))
            item=inspect_raceroom_result(p,"Alice Racer")
            self.assertIsNotNone(item)
            self.assertEqual(item["position_local"],2)
            self.assertFalse(item["lfm_daily_confirmed"])
            self.assertFalse(item["auto_points"])
            self.assertEqual(item["status"],"pending_official_source_and_staff_review")

    def test_completed_sessions_detected_for_four_games_without_auto_points(self):
        with tempfile.TemporaryDirectory() as folder:
            source=archive_root(folder)
            for game in ("AC","ACC","LMU","R3E"):
                file=source/("session_"+game+".coaching.json")
                file.write_text(json.dumps({
                    "session_id":"session_"+game,"game":game,"session_type":"race",
                    "valid_timed_laps":10,"best_lap_s":94.4,
                    "track":"Spa","car":"GT3"}),encoding="utf-8")
                import os
                completed=time.time()-10
                os.utime(file,(completed,completed))
            self.assertEqual(scan_vce_completed_sessions(folder),4)
            self.assertEqual(scan_vce_completed_sessions(folder),0)
            for p in queue_root(folder).glob("session_*.json"):
                candidate=json.loads(p.read_text(encoding="utf-8"))
                self.assertIsNone(candidate["position_local"])
                self.assertFalse(candidate["lfm_daily_confirmed"])
                self.assertFalse(candidate["auto_points"])

    def test_reject_in_progress_and_other_files(self):
        with tempfile.TemporaryDirectory() as folder:
            p=pathlib.Path(folder)/"Race1.txt"
            p.write_text(json.dumps({"results":[{"name":"Alice","place":1}]}),encoding="utf-8")
            self.assertIsNone(inspect_raceroom_result(p,"Alice"))


if __name__=="__main__":
    unittest.main()
