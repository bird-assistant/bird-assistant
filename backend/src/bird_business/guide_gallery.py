import re
from functools import lru_cache
from urllib.parse import urlsplit

from bird_business.field_guide import fetch_bytes, observation_thumbnail, read_data, render_thumbnail

LICENSES = {
    "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
    "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
}
ORIGIN = "https://inaturalist-open-data.s3.amazonaws.com/photos/"
SOURCE = "https://www.inaturalist.org/photos/"


def pack_photo(photo):
    match = re.fullmatch(re.escape(ORIGIN) + r"([0-9]+)/medium\.(jpg|jpeg|png)", photo.get("download", ""))
    license_name = photo.get("license")
    credit = (photo.get("credit") or "").strip()
    if not match or not credit or license_name not in LICENSES:
        return None
    if photo.get("sourceUrl") != SOURCE + match[1] or photo.get("licenseUrl") != LICENSES[license_name]:
        return None
    return {"id": match[1], "ext": match[2], "credit": credit, "license": license_name}


def download_url(photo):
    return ORIGIN + photo["id"] + "/medium." + photo["ext"]


def entries(directory, species):
    return read_data(directory / "guide_wikimedia.json").get(species, []) + read_data(
        directory / "guide_gallery.json"
    ).get(species, [])


@lru_cache(maxsize=12)
def encyclopedia_image(url):
    parsed = urlsplit(url)
    if parsed.scheme != "https" or parsed.netloc not in {"upload.wikimedia.org", "thumb.wikimedia.org"}:
        raise ValueError("Unknown Wikimedia image")
    return render_thumbnail(fetch_bytes(url, 8_000_000))


def entry_image(entry):
    if "thumbnail" in entry:
        return encyclopedia_image(entry["thumbnail"])
    return observation_thumbnail(download_url(entry))


def guide_photos(directory, species, cover):
    photos = []
    for entry in entries(directory, species):
        if "thumbnail" in entry:
            metadata = {key: entry[key] for key in ("id", "sourceUrl", "licenseUrl", "license", "credit")}
            photos.append({**metadata, "provider": "维基共享资源"})
            continue
        source = SOURCE + entry["id"]
        if cover and cover.get("sourceUrl") == source:
            continue
        photos.append(
            {
                "id": entry["id"],
                "sourceUrl": source,
                "credit": entry["credit"],
                "license": entry["license"],
                "licenseUrl": LICENSES[entry["license"]],
            }
        )
    if cover:
        if photos and photos[0]["id"].startswith("wm-"):
            photos.append({**cover, "id": "cover"})
        else:
            photos.insert(0, cover)
    return photos
