"""Read-only, in-process spatial index for the selected map point."""

import json
from datetime import UTC, datetime
from importlib.resources import files


class DistrictIndex:
    def __init__(self):
        # Optional dependencies. Read packaged GeoJSON once, without a writable
        # home directory, a pickle cache, or sending the user's point elsewhere.
        from shapely import STRtree, from_geojson

        data = files("fast_geocn") / "data"

        def names(level):
            features = json.loads((data / f"{level}.geojson").read_bytes())["features"]
            return {
                f["properties"]["gb"].removeprefix("156"): f["properties"]["name"]
                for f in features
                if f["geometry"]["type"] in ("Polygon", "MultiPolygon")
            }

        provinces, cities = names("province"), names("city")
        raw = (data / "district.geojson").read_bytes()
        features = json.loads(raw)["features"]
        polygons = []
        self.records = []
        for feature, geometry in zip(features, from_geojson(raw).geoms, strict=True):
            if geometry.geom_type not in ("Polygon", "MultiPolygon"):
                continue
            props = feature["properties"]
            code = props["gb"].removeprefix("156")
            province_code = code[:2] + "0000"
            # Municipalities use the province code at both levels. Some
            # province-administered counties have no intermediate city.
            city = cities.get(code[:4] + "00") or cities.get(province_code, "")
            polygons.append(geometry)
            self.records.append((provinces[province_code], city, props["name"], code))
        self.tree = STRtree(polygons)

    def lookup(self, point):
        from fast_geocn import gcj02_to_wgs84
        from shapely import Point

        lon, lat = point.longitude, point.latitude
        if point.system == "GCJ-02":
            lon, lat = gcj02_to_wgs84(lon, lat)
        hits = self.tree.query(Point(lon, lat), predicate="within")
        # Never replace a missing or ambiguous match with a nearest city.
        if len(hits) != 1:
            return {"version": 1, "available": False, "code": "PLACE_NOT_FOUND"}
        province, city, district, code = self.records[hits[0]]
        return {
            "version": 1,
            "available": True,
            "label": " · ".join(dict.fromkeys(part for part in (province, city, district) if part)),
            "province": province,
            "city": city,
            "district": district,
            "adcode": code,
            "precision": "district",
            "scope": "selected-centre",
            "source": {
                "provider": "离线行政区划 · Fast-GeoCN 1.1.3",
                "retrievedAt": datetime.now(UTC).isoformat(),
            },
        }
