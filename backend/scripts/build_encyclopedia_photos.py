import argparse
import csv
import json
import re
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from io import BytesIO
from pathlib import Path
from time import sleep
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from PIL import Image, ImageOps

AGENT = "BirdAssistantFieldGuide/1.0 (https://github.com/bird-assistant/bird-assistant)"
COMMONS = "commons.wikimedia.org"
REJECT = re.compile(
    r"illustration|painting|lithograph|taxiderm|specimen|range map|drawing|bird eggs|"
    r"monograph of the|Keulemans|Gould\.jpg|Gronvold|Thorburn",
    re.I,
)


def fetch(url, limit):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=18) as response:
                data = response.read(limit + 1)
            if len(data) > limit:
                raise ValueError("Oversize Wikimedia response")
            return data
        except OSError:
            if attempt == 2:
                raise
            sleep(2**attempt)


def query(host, **params):
    args = {"action": "query", "format": "json", **params}
    return json.loads(fetch("https://" + host + "/w/api.php?" + urlencode(args), 12_000_000))["query"]


def resolve_leads(names):
    result = query("en.wikipedia.org", titles="|".join(names), redirects=1, prop="pageimages", piprop="name")
    redirects = {item["from"]: item["to"] for item in result.get("redirects", [])}
    pages = {page["title"]: page.get("pageimage", "") for page in result["pages"].values()}
    return {name: pages.get(redirects.get(name, name), "").replace("_", " ") for name in names}


def plain(value):
    return " ".join(unescape(re.sub("<[^>]+>", " ", value)).split())


def metadata(page, scientific):
    info = (page.get("imageinfo") or [{}])[0]
    if info.get("mime") != "image/jpeg":
        return None
    fields = {
        key: plain(val["value"]) for key, val in info["extmetadata"].items() if isinstance(val["value"], str)
    }
    evidence = " ".join([page["title"], fields.get("Categories", ""), fields.get("ImageDescription", "")])
    if not re.search(r"\b" + re.escape(scientific) + r"\b", evidence, re.I) or REJECT.search(evidence):
        return None
    license_url = fields.get("LicenseUrl", "").replace("http://", "https://").rstrip("/")
    if fields.get("LicenseShortName") == "Public domain":
        license_url = "https://creativecommons.org/publicdomain/mark/1.0"
    if not re.fullmatch(
        r"https://creativecommons\.org/(?:licenses/by(?:-sa)?/[1-4]\.\d(?:/[a-z-]+)?"
        r"|publicdomain/(?:zero|mark)/1\.0)",
        license_url,
    ):
        return None
    credit = fields.get("Attribution") or fields.get("Artist")
    thumb = info["thumburl"].split("?")[0]
    if not credit or urlsplit(thumb).hostname not in {"upload.wikimedia.org", "thumb.wikimedia.org"}:
        return None
    return {
        "id": "wm-" + str(page["pageid"]),
        "credit": credit,
        "license": fields["LicenseShortName"],
        "licenseUrl": license_url + "/",
        "sourceUrl": info["descriptionurl"],
        "thumbnail": thumb,
    }


def save_image(photo, directory):
    path = directory / (photo["id"] + ".jpg")
    if not path.exists():
        with Image.open(BytesIO(fetch(photo["thumbnail"], 8_000_000))) as source:
            if source.format != "JPEG" or source.width * source.height > 20_000_000:
                raise ValueError("Unexpected image")
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((720, 720))
            temp = path.with_suffix(".part")
            image.save(temp, format="JPEG", quality=82)
            temp.replace(path)


def batch(names, directory):
    leads = resolve_leads(names)
    titles = ["File:" + name for name in leads.values() if name]
    if not titles:
        return {}
    result = query(
        COMMONS,
        titles="|".join(titles),
        prop="imageinfo",
        iiprop="url|extmetadata|mime",
        iiurlwidth=500,
        iiextmetadatafilter="Artist|Attribution|LicenseShortName|LicenseUrl|ImageDescription|Categories",
    )
    files = {page["title"]: page for page in result["pages"].values()}
    output = {}
    for name, title in leads.items():
        photo = metadata(files.get("File:" + title, {}), name)
        if photo:
            try:
                save_image(photo, directory)
                output[name] = [photo]
            except (ValueError, OSError) as error:
                print(name, str(error)[:100], flush=True)
    return output


def category_photos(scientific, previous, target, directory):
    selected = {item["id"]: item for item in previous}
    continuation = {}
    for _ in range(3):
        params = dict(
            generator="categorymembers",
            gcmtitle="Category:" + scientific,
            gcmtype="file",
            gcmlimit=15,
            prop="imageinfo",
            iiprop="url|extmetadata|mime",
            iiurlwidth=500,
            iiextmetadatafilter="Artist|Attribution|LicenseShortName|LicenseUrl|ImageDescription|Categories",
        )
        args = urlencode({"action": "query", "format": "json", **params, **continuation})
        result = json.loads(fetch("https://" + COMMONS + "/w/api.php?" + args, 12_000_000))
        for page in result.get("query", {}).get("pages", {}).values():
            photo = metadata(page, scientific)
            if photo and photo["id"] not in selected:
                try:
                    save_image(photo, directory)
                    selected[photo["id"]] = photo
                except (ValueError, OSError):
                    continue
                if len(selected) >= target:
                    return list(selected.values())
        continuation = result.get("continue")
        if not continuation:
            break
    return list(selected.values())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--observations", type=Path, required=True)
    parser.add_argument("--images", type=Path, required=True)
    default_catalog = Path(__file__).resolve().parents[1] / "config/catalog"
    parser.add_argument("--catalog", type=Path, default=default_catalog)
    parser.add_argument("--categories", action="store_true", help="Fill gaps using species categories")
    args = parser.parse_args()
    eligible = json.loads(args.observations.read_text())
    with (args.catalog / "avilist_v2026_global.csv").open(encoding="utf-8-sig") as source:
        taxa = {
            row["scientific_name"]: row["species_id"]
            for row in csv.DictReader(source)
            if row["species_id"] in eligible and row["enabled"].lower() == "true"
        }
    manifest = args.catalog / "guide_wikimedia.json"
    data = json.loads(manifest.read_text()) if manifest.exists() else {}
    names = [name for name, species in taxa.items() if species not in data]
    args.images.mkdir(exist_ok=True, parents=True)
    with ThreadPoolExecutor(max_workers=4) as executor:
        if args.categories:
            gallery_file = args.catalog / "guide_gallery.json"
            other = json.loads(gallery_file.read_text()) if gallery_file.exists() else {}
            jobs = {
                executor.submit(
                    category_photos,
                    name,
                    data.get(species, []),
                    max(1, 4 - len(other.get(species, []))),
                    args.images,
                ): name
                for name, species in taxa.items()
                if len(data.get(species, [])) < max(1, 4 - len(other.get(species, [])))
            }
        else:
            jobs = {
                executor.submit(batch, names[start : start + 15], args.images): None
                for start in range(0, len(names), 15)
            }
        for job, name in jobs.items():
            try:
                found = {name: job.result()} if name else job.result()
                data.update({taxa[key]: photos for key, photos in found.items() if photos})
            except (ValueError, OSError, KeyError) as error:
                print("Wikimedia batch", str(error)[:120], flush=True)
            temporary = manifest.with_suffix(".tmp")
            temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
            temporary.replace(manifest)
            print("Wikimedia species", len(data), flush=True)


if __name__ == "__main__":
    main()
