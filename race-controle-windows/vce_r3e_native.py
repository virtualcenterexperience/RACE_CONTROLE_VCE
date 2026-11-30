"""RaceRoom 3.6 read-only telemetry adapter for Race Control VCE.

Offsets are from the upstream KW Studios R3E shared memory header:
https://github.com/kwstudios-sweden/r3e-api/blob/master/sample-c/src/r3e.h
The header uses #pragma pack(push,1). The player block is sampled natively:
no injection, no modifications to game files, and no fabricated measurements.
"""
import ctypes as ct
from ctypes import wintypes
import math
import os
import struct
import time
from core import Frame

FILE_MAP_READ = 0x0004
LAYOUT_BYTES = 44024
R3E_MAJOR = 3
R3E_MINOR = 6
MEMORY_NAMES = (r"Local\$R3E", "$R3E")

# Offsets in r3e_shared (packed 1, R3E 3.6 header).
O = {
    "version_major": 0, "version_minor": 4,
    "game_mode": 16, "game_paused": 20, "game_in_replay": 28,
    "player_ticks": 44, "track": 600, "layout": 664,
    "session_type": 780, "completed_laps": 1028,
    "lap_pos": 1044, "best_lap_s": 1068,
    "previous_lap_s": 1084, "current_lap_s": 1100,
    "car_speed_mps": 1392, "engine_rps": 1396,
    "gear": 1408, "world_x": 1416, "world_z": 1424,
    "fuel": 1456, "throttle": 1500, "brake": 1508,
    "steer": 1524, "player_name": 1876,
    "position": 962, "num_cars": 2008,
}
# R3E position is in r3e_shared scoring block; it must not be used for
# official classification unless verified at race end and with penalties.
# Reference: KW Studios sample C header, R3E 3.6.


def _bounded(value, minimum, maximum):
    if not isinstance(value, (float, int)) or not math.isfinite(value):
        return None
    if not minimum <= value <= maximum:
        return None
    return value


def _i(b, field):
    return struct.unpack_from("<i", b, O[field])[0]


def _f(b, field):
    return struct.unpack_from("<f", b, O[field])[0]


def _text(b, field):
    return b[O[field]:O[field] + 64].split(b"\x00", 1)[0].decode("utf-8", "replace").strip()[:100]


def decode_frame(data, last_ticks=None):
    """Return a Frame only for a valid fresh native game frame."""
    if len(data) < LAYOUT_BYTES:
        return None
    if (_i(data, "version_major"), _i(data, "version_minor")) != (R3E_MAJOR, R3E_MINOR):
        return None  # Fail closed: never guess offsets for other API revisions.
    if _i(data, "game_paused") or _i(data, "game_in_replay"):
        return None
    ticks = _i(data, "player_ticks")
    if ticks <= 0 or ticks == last_ticks:
        return None
    speed = _bounded(_f(data, "car_speed_mps"), 0, 170)
    if speed is None:
        return None
    progress = _bounded(_f(data, "lap_pos"), 0, 1)
    lap = _i(data, "completed_laps")
    throttle = _bounded(_f(data, "throttle"), 0, 1)
    brake = _bounded(_f(data, "brake"), 0, 1)
    steer = _bounded(_f(data, "steer"), -1, 1)
    current = _bounded(_f(data, "current_lap_s"), 0, 3600)
    previous = _bounded(_f(data, "previous_lap_s"), 0, 3600)
    session_id = _i(data, "session_type")
    session_type = {0: "practice", 1: "qualifying", 2: "race", 3: "warmup"}.get(session_id, "other")
    engine_rps = _bounded(_f(data, "engine_rps"), 0, 1000)
    world_x = _bounded(_f(data, "world_x"), -1000000, 1000000)
    world_z = _bounded(_f(data, "world_z"), -1000000, 1000000)
    frame = Frame(timestamp=time.time(), lap=max(0, lap),
        lap_pos=progress, speed_kmh=round(speed * 3.6, 3),
        throttle=throttle, brake=brake, steer=steer,
        gear=_i(data, "gear"),
        rpm=int(engine_rps*60/(2*math.pi)) if engine_rps is not None else None,
        fuel_l=_bounded(_f(data, "fuel"), 0, 2000),
        lap_time_ms=int(current*1000) if current is not None else None,
        last_lap_ms=int(previous*1000) if previous is not None else None,
        world_x=world_x, world_z=world_z,
        track=" · ".join(filter(None, (_text(data,"track"), _text(data,"layout")))) or "RaceRoom",
        car="RaceRoom (ID non exposé)", session_type=session_type,
        extra={"game_mode":_i(data, "game_mode"), "r3e_ticks":ticks})
    return frame


def mapping_available():
    if os.name != "nt":
        return False
    kernel = ct.WinDLL("kernel32", use_last_error=True)
    kernel.OpenFileMappingW.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.LPCWSTR)
    kernel.OpenFileMappingW.restype = wintypes.HANDLE
    kernel.CloseHandle.argtypes = (wintypes.HANDLE,)
    for name in MEMORY_NAMES:
        handle=kernel.OpenFileMappingW(FILE_MAP_READ, False, name)
        if handle:
            kernel.CloseHandle(handle)
            return True
    return False


class RaceRoomAdapter:
    game = "R3E"

    def __init__(self):
        if os.name != "nt":
            raise RuntimeError("RaceRoom shared memory is Windows-only.")
        kernel = ct.WinDLL("kernel32", use_last_error=True)
        self.kernel=kernel
        kernel.OpenFileMappingW.argtypes=(wintypes.DWORD,wintypes.BOOL,wintypes.LPCWSTR)
        kernel.OpenFileMappingW.restype=wintypes.HANDLE
        kernel.MapViewOfFile.argtypes=(wintypes.HANDLE,wintypes.DWORD,wintypes.DWORD,wintypes.DWORD,ct.c_size_t)
        kernel.MapViewOfFile.restype=ct.c_void_p
        kernel.UnmapViewOfFile.argtypes=(ct.c_void_p,)
        kernel.CloseHandle.argtypes=(wintypes.HANDLE,)
        self.handle=None
        self.ptr=None
        self.last_ticks=None
        for name in MEMORY_NAMES:
            h=kernel.OpenFileMappingW(FILE_MAP_READ,False,name)
            if h:
                self.handle=h
                break
        if not self.handle:
            raise OSError("RaceRoom n'a pas publié sa mémoire partagée R3E.")
        self.ptr=kernel.MapViewOfFile(self.handle,FILE_MAP_READ,0,0,LAYOUT_BYTES)
        if not self.ptr:
            self.close()
            raise OSError("Mémoire RaceRoom inaccessible en lecture seule.")

    def read(self):
        if not self.ptr:
            return None
        before=ct.string_at(self.ptr + O["player_ticks"],4)
        blob=ct.string_at(self.ptr,LAYOUT_BYTES)
        after=ct.string_at(self.ptr + O["player_ticks"],4)
        if before!=after:
            return None
        frame=decode_frame(blob,self.last_ticks)
        if frame is not None:
            self.last_ticks=_i(blob,"player_ticks")
        return frame

    def sample(self):
        return self.read()

    def close(self):
        if self.ptr:
            self.kernel.UnmapViewOfFile(self.ptr)
            self.ptr=None
        if self.handle:
            self.kernel.CloseHandle(self.handle)
            self.handle=None
