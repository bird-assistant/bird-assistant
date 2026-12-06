import json
import math
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from time import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from bird_business.community_geo import gcj

BEIJING = timezone(timedelta(hours=8))


def read_json(request, timeout, limit):
    with urlopen(request, timeout=timeout) as response:
        content = response.read(limit + 1)
    if len(content) > limit:
        raise ValueError("response too large")
    return json.loads(content)


@lru_cache(maxsize=128)
def forecast_grid(latitude, longitude, hour_bucket):
    query = urlencode({"lat": latitude, "lon": longitude})
    request = Request(
        "https://api.met.no/weatherapi/locationforecast/2.0/compact?" + query,
        headers={"User-Agent": "BirdAssistant/1.0 (https://api.auroraliu.cn:8080)"},
    )
    return read_json(request, 5, 450000)["properties"]


def weather_at(point, start, duration):
    unavailable = {
        "available": False,
        "hours": [],
        "source": "MET Norway · CC BY 4.0",
        "sourceUrl": "https://api.met.no/weatherapi/locationforecast/2.0/documentation",
        "windowStart": start.isoformat(),
        "windowEnd": (start + timedelta(hours=duration)).isoformat(),
        "queryPrecision": "rounded-0.1-degree",
    }
    lat, lon = point["latitude"], point["longitude"]
    shifted_lat, shifted_lon = gcj(lat, lon, "WGS84")
    try:
        forecast = forecast_grid(
            round(2 * lat - shifted_lat, 1), round(2 * lon - shifted_lon, 1), int(time() // 3600)
        )
        hours = []
        rows = forecast["timeseries"]
        if not isinstance(rows, list) or len(rows) > 500:
            return unavailable
        units = forecast.get("meta", {}).get("units", {})
        if any(
            key in units and units[key] != expected
            for key, expected in (
                ("air_temperature", "celsius"),
                ("wind_speed", "m/s"),
                ("precipitation_amount", "mm"),
            )
        ):
            return unavailable
        seen = set()
        for row in rows:
            try:
                instant = datetime.fromisoformat(row["time"])
                if instant.tzinfo is None:
                    continue
                instant = instant.astimezone(BEIJING)
            except (KeyError, ValueError, TypeError):
                continue
            if not start <= instant < start + timedelta(hours=duration):
                continue
            if instant in seen:
                continue
            try:
                data = row["data"]
                details = data["instant"]["details"]
                temp, wind = details["air_temperature"], details["wind_speed"]
                rain = data.get("next_1_hours", {}).get("details", {}).get("precipitation_amount")
            except (KeyError, TypeError, AttributeError):
                continue
            if any(type(n) not in (float, int) or not math.isfinite(n) for n in (temp, wind)):
                continue
            if not -100 <= temp <= 70 or not 0 <= wind <= 150:
                continue
            if type(rain) not in (float, int) or not math.isfinite(rain) or not 0 <= rain <= 2000:
                rain = None
            seen.add(instant)
            hours.append(
                {
                    "at": instant.isoformat(),
                    "hour": instant.strftime("%H:%M"),
                    "temp": temp,
                    "wind": wind,
                    "rain": rain,
                }
            )
        hours.sort(key=lambda h: h["at"])
        updated = forecast.get("meta", {}).get("updated_at")
        try:
            stamp = datetime.fromisoformat(updated)
            updated = stamp.isoformat() if stamp.tzinfo else None
        except (ValueError, TypeError):
            updated = None
        return {
            **unavailable,
            "available": bool(hours),
            "hours": hours,
            "updated": updated,
        }
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return unavailable
