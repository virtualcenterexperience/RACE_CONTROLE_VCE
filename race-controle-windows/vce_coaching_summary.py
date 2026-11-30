"""RACE CONTROL VCE 3.9.3 — bilans de coaching locaux, à partir de tours réels.

Ne lit que les archives internes VCE. Aucun accès aux processus protégés, aux
fichiers du jeu, à l'anti-triche, ni au matériel du simulateur.
"""
import json
import math
import statistics
from pathlib import Path


def _number(value):
    return float(value) if type(value) in (float, int) and math.isfinite(value) else None


def _median(values):
    values = [float(v) for v in values if _number(v) is not None]
    return statistics.median(values) if values else None


def _mad(values):
    values = [float(v) for v in values if _number(v) is not None]
    center = _median(values)
    return 1.4826 * statistics.median(abs(v-center) for v in values) if center is not None else None


def _availability(samples, field):
    if not samples:
        return 0
    return round(sum(_number(s.get(field)) is not None for s in samples if isinstance(s, dict))/len(samples), 3)


def build_summary(session):
    """Report only observed values. Do not assign pace loss without a reference."""
    if not isinstance(session, dict):
        raise ValueError("Session JSON invalide")
    valid_laps = []
    laps = session.get("laps")
    if not isinstance(laps, list):
        raise ValueError("Tours absents")
    all_laps = len(laps)
    for lap in laps:
        if not isinstance(lap, dict) or lap.get("partial") is True or lap.get("valid") is False:
            continue
        ms = _number(lap.get("lap_time_ms"))
        if ms is None or ms <= 0 or ms > 3600000:
            continue
        samples = [s for s in lap.get("samples", []) if isinstance(s, dict)] if isinstance(lap.get("samples"), list) else []
        valid_laps.append({"lap_number": lap.get("lap_number"), "lap_time_s": round(ms/1000, 6),
                           "samples": samples})
    times = [lap["lap_time_s"] for lap in valid_laps]
    dataset = [s for lap in valid_laps for s in lap["samples"]]
    median = _median(times)
    channels = {
        name: _availability(dataset, name)
        for name in ("speed_kmh", "brake", "throttle", "steer", "lap_pos", "world_x", "world_z")
    }
    # Availability and pedal occupancy are descriptive measurements, not inferred technique.
    brake = [s["brake"] for s in dataset if _number(s.get("brake")) is not None and 0 <= s["brake"] <= 1]
    throttle = [s["throttle"] for s in dataset if _number(s.get("throttle")) is not None and 0 <= s["throttle"] <= 1]
    summaries = {
        "brake_samples_over_10pct": sum(x > .1 for x in brake) if brake else None,
        "brake_samples_total": len(brake),
        "throttle_samples_over_90pct": sum(x > .9 for x in throttle) if throttle else None,
        "throttle_samples_total": len(throttle)
    }
    return {
        "schema_version": "vce-coaching-3.9.3",
        "source": "Race Control VCE archive (read-only analysis)",
        "session_id": str(session.get("session_id") or "")[:100],
        "game": str(session.get("game") or "")[:80],
        "session_type": str(session.get("session_type") or "")[:40],
        "status": str(session.get("status") or "")[:40],
        "ended_at": str(session.get("ended_at") or "")[:45],
        "track": str(session.get("track") or "")[:120],
        "car": str(session.get("car") or "")[:120],
        "all_laps": all_laps,
        "valid_timed_laps": len(times),
        "best_lap_s": min(times) if times else None,
        "median_lap_s": round(median, 6) if median is not None else None,
        "robust_spread_mad_s": round(_mad(times), 6) if len(times) >= 3 else None,
        "channels_coverage": channels,
        "descriptive_inputs": summaries,
        "evidence_limitations": [
            "Sans tour de référence comparable, la cause et l'emplacement des pertes ne sont pas mesurés.",
            "La dispersion sur moins de trois tours n'est pas calculée.",
            "Les canaux absents restent absents; les ratios décrivent les échantillons, pas une durée.",
            "Comparer uniquement sessions avec voiture, tracé, météo, carburant, pneus et setup documentés."
        ],
        "coaching_session_capture": "archive after session / not a live coaching recorder",
        "diagnosis": None,
        "automatic_xp": False
    }


def export_summary(session, target):
    """Atomic creation only; caller decides which session to archive."""
    from vce_local_archive import atomic_text
    path = Path(target)
    if path.suffix.lower() != ".json":
        raise ValueError("Destination coaching non JSON")
    summary = build_summary(session)
    atomic_text(path, json.dumps(summary, ensure_ascii=False, indent=2, allow_nan=False))
    return path
