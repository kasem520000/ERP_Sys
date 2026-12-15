#!/usr/bin/env python3
"""Independent Python implementation of the NOAA "General Solar Position
Calculations" formula set — the SAME disclosed method the W-233 prayer-times
service implements in TypeScript. Used ONCE, at authoring time, to derive the
spec's anchor fixtures (the algorithm's own output, computed independently —
NOT official announced prayer times). Rounding matches JS Math.round for
positive values: floor(x + 0.5).

PLACEMENT (disclosed at the wave's commit + gates log): committed HERE —
audit-evidence/phase063-plan/, the W-230 precedent's own home for one-off
verification artifacts (chain-from-zero-w230.mjs) — NOT agent-ctx/, which
carries only the planning/handoff .md canon (no script ever tracked there);
agent-ctx/tmp/ was a workspace-local scratch path, deleted once this file
landed in the evidence envelope. The suite it proves:
apps/api/src/modules/localization/__tests__/prayer-times.spec.ts (the
anchor arms) + its verbatim web mirror
apps/web/lib/__tests__/prayer-times.test.ts.
"""
import math
import datetime as dt

def day_angle(n):
    # n = 1-based day of year
    return 2.0 * math.pi * (n - 1) / 365.0

def declination_rad(n):
    B = day_angle(n)
    return (0.006918
            - 0.399912 * math.cos(B)
            + 0.070257 * math.sin(B)
            - 0.006758 * math.cos(2 * B)
            + 0.000907 * math.sin(2 * B)
            - 0.002697 * math.cos(3 * B)
            + 0.00148 * math.sin(3 * B))

def eqtime_minutes(n):
    B = day_angle(n)
    return 229.18 * (0.000075
                     + 0.001868 * math.cos(B)
                     - 0.032077 * math.sin(B)
                     - 0.014615 * math.cos(2 * B)
                     - 0.040849 * math.sin(2 * B))

def hour_degrees(altitude_deg, lat_deg, decl_rad):
    # cos H = (sin h - sin phi sin delta) / (cos phi cos delta)
    lat = math.radians(lat_deg)
    h = math.radians(altitude_deg)
    x = (math.sin(h) - math.sin(lat) * math.sin(decl_rad)) / (math.cos(lat) * math.cos(decl_rad))
    if x < -1.0 or x > 1.0:
        return None
    return math.degrees(math.acos(x))

def round_half_up(x):
    return math.floor(x + 0.5)

def prayer_times(date, lat, lng, utc_offset_minutes):
    n = date.timetuple().tm_yday
    decl = declination_rad(n)
    eot = eqtime_minutes(n)
    # solar noon (local clock minutes of day):
    # UTC solar noon = 12h - lng/15h - E/60h  -> local = UTC + o/60h
    solar_noon_utc_hours = 12.0 - lng / 15.0 - eot / 60.0
    dhuhr_min = solar_noon_utc_hours * 60.0 + utc_offset_minutes

    def event(altitude_deg, rising):
        H = hour_degrees(altitude_deg, lat, decl)
        if H is None:
            return None
        hours = H / 15.0
        return dhuhr_min - hours * 60.0 if rising else dhuhr_min + hours * 60.0

    fajr = event(-18.5, True)
    shurooq = event(-0.833, True)
    asr_alt = math.degrees(math.atan(1.0 / (1.0 + math.tan(abs(math.radians(lat) - decl)))))
    asr = event(asr_alt, False)
    maghrib = event(-0.833, False)
    isha = None
    if abs(lat) >= 16.48 and abs(lat) <= 48.5:
        if maghrib is not None:
            isha = maghrib + 90.0
    else:
        isha = event(-18.5, False)

    out = {}
    for name, v in [("fajr", fajr), ("shurooq", shurooq), ("dhuhr", dhuhr_min),
                    ("asr", asr), ("maghrib", maghrib), ("isha", isha)]:
        if v is None:
            out[name] = None
        else:
            v = v % 1440.0
            out[name] = f"{round_half_up(v)//60:02d}:{round_half_up(v)%60:02d}"
    return out

CITIES = {
    "Mecca": (21.4225, 39.8262, 180),
    "Riyadh": (24.7136, 46.6753, 180),
    "Abu Dhabi": (24.4539, 54.3773, 240),
    "Manama": (26.2285, 50.5860, 180),
    "Kuwait City": (29.3759, 47.9774, 180),
    "Doha": (25.2854, 51.5310, 180),
    "Muscat": (23.5880, 58.3829, 240),
    "Sana'a": (15.3694, 44.1910, 180),
    "Aden": (12.7895, 45.0357, 180),
    "Amman": (31.9539, 35.9106, 180),
    "Cairo": (30.0444, 31.2357, 120),
}

CASES = [
    ("Mecca", dt.date(2026, 12, 15)),
    ("Riyadh", dt.date(2026, 6, 21)),
    ("Mecca", dt.date(2026, 3, 20)),   # equinox
    ("Mecca", dt.date(2026, 9, 23)),   # equinox
    ("Sana'a", dt.date(2026, 6, 21)),  # below the 16.48 band -> angular isha
    ("Aden", dt.date(2026, 12, 15)),
    ("Amman", dt.date(2026, 12, 15)),
    ("Cairo", dt.date(2026, 12, 15)),
    ("Doha", dt.date(2026, 12, 15)),
    ("Muscat", dt.date(2026, 12, 15)),
    ("Kuwait City", dt.date(2026, 12, 15)),
    ("Manama", dt.date(2026, 12, 15)),
    ("Abu Dhabi", dt.date(2026, 12, 15)),
    ("Riyadh", dt.date(2026, 12, 15)),
    ("Mecca", dt.date(2026, 6, 21)),
    ("Mecca", dt.date(2026, 7, 1)),
    ("Amman", dt.date(2026, 6, 21)),
    ("Cairo", dt.date(2026, 6, 21)),
]

for city, date in CASES:
    lat, lng, off = CITIES[city]
    print(f"{city} {date.isoformat()} (lat {lat}, lng {lng}, utc+{off/60:g}):")
    times = prayer_times(date, lat, lng, off)
    for k, v in times.items():
        print(f"  {k}: {v}")

# polar refusal checks
print("\nPolar checks (should be None / not computable):")
for city_name, lat, lng in [("Tromso-style 69.65N", 69.6492, 18.9553), ("Alert-style 82.5N", 82.5, -62.3)]:
    t = prayer_times(dt.date(2026, 6, 21), lat, lng, 120)
    print(f"  {city_name} 2026-06-21: {t}")
