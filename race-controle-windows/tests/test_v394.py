"""Offline synthetic telemetry validation for the read-only R3E 3.6 adapter."""
import pathlib
import struct
import sys
import unittest

ROOT=pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"agent"))
from vce_r3e_native import decode_frame, O, LAYOUT_BYTES


class RaceRoomTests(unittest.TestCase):
    def make_frame(self):
        frame=bytearray(LAYOUT_BYTES)
        for key,value in {
            "version_major":3,"version_minor":6,"player_ticks":11233,
            "game_mode":5,"session_type":2,"completed_laps":7,"gear":4
        }.items():
            struct.pack_into("<i",frame,O[key],value)
        for key,value in {
            "lap_pos":.55,"car_speed_mps":48.5,"engine_rps":100.0,
            "throttle":.91,"brake":.12,"steer":-.2,
            "current_lap_s":83.1,"previous_lap_s":82.0,
            "world_x":123.0,"world_z":-456.0,"fuel":38.2
        }.items():
            struct.pack_into("<f",frame,O[key],value)
        frame[O["track"]:O["track"]+3]=b"Spa"
        frame[O["layout"]:O["layout"]+2]=b"GP"
        return frame

    def test_scoring_and_controls(self):
        b=self.make_frame()
        f=decode_frame(b)
        self.assertIsNotNone(f)
        self.assertEqual(f.lap,7)
        self.assertEqual(f.session_type,"race")
        self.assertAlmostEqual(f.speed_kmh,174.6,2)
        self.assertAlmostEqual(f.lap_pos,.55,4)
        self.assertAlmostEqual(f.throttle,.91,4)
        self.assertAlmostEqual(f.brake,.12,4)
        self.assertAlmostEqual(f.world_x,123.0,4)
        self.assertAlmostEqual(f.world_z,-456.0,4)
        self.assertEqual(f.last_lap_ms,82000)
        self.assertEqual(f.track,"Spa · GP")
        self.assertEqual(f.extra["r3e_ticks"],11233)

    def test_never_invent_unavailable_frames(self):
        b=self.make_frame()
        self.assertIsNone(decode_frame(b,11233))
        struct.pack_into("<i",b,O["game_paused"],1)
        self.assertIsNone(decode_frame(b))
        struct.pack_into("<i",b,O["game_paused"],0)
        struct.pack_into("<i",b,O["version_minor"],7)
        self.assertIsNone(decode_frame(b))
        self.assertIsNone(decode_frame(b[:150]))

    def test_invalid_pedals_are_missing(self):
        b=self.make_frame()
        struct.pack_into("<f",b,O["throttle"],-1.0)
        f=decode_frame(b)
        self.assertIsNone(f.throttle)


if __name__=="__main__":
    unittest.main()
