"""Build the Android pilot without a remote web frontend or a backend login."""
import base64, csv, hashlib, json, os, secrets, shutil, subprocess, zipfile
from pathlib import Path

os.chdir(Path(__file__).resolve().parent)
B, D = Path(".build"), Path(".deps")
A = B / "assets"
ROOT = Path("..")
# Both the team tree and a checkout of the private candidate can provide mini-program art.
MP = ROOT / "miniprogram" if (ROOT/"miniprogram/design").exists() else ROOT
CAT = Path(os.getenv("YUJI_CATALOG", "../backend/config/catalog"))
sdk = Path(os.environ.get("ANDROID_HOME", str(Path.home()/"Android/Sdk")))
jar = Path(os.environ.get("ANDROID_JAR", str(sdk/"platforms/android-35/android.jar"))).resolve()
bt = Path(os.environ.get("BUILD_TOOLS", str(sdk/"build-tools/35.0.0"))).resolve()
def run(*args, **kwargs):
    cmd=[str(v) for v in args]
    if os.name=="nt" and Path(cmd[0]).name in ("apksigner","d8"):
        cmd[0]+=".bat"
    subprocess.run(cmd, check=True, **kwargs)

def fetch(name, url, digest):
    dest = D/name
    if not dest.exists():
        tmp = dest.with_suffix(".part")
        run("curl", "--fail", "-sSL", "--retry", "3", url, "-o", tmp)
        if hashlib.sha256(tmp.read_bytes()).hexdigest() != digest:
            raise ValueError(name)
        tmp.replace(dest)
    if hashlib.sha256(dest.read_bytes()).hexdigest() != digest:
        raise ValueError(name)
    return dest

# The catalogue is also supplied as a standalone checkout (YUJI_CATALOG).
# Match the backend field guide's Chinese terms without importing the service.
VOCAB = {
    "Coastal": "海岸",
    "Desert": "荒漠",
    "Forest": "森林",
    "Grassland": "草地",
    "Human Modified": "人类活动环境",
    "Marine": "海洋",
    "Riverine": "河流",
    "Rock": "岩地",
    "Shrubland": "灌丛",
    "Wetland": "湿地",
    "Woodland": "疏林",
    "Aquatic predator": "水生动物",
    "Frugivore": "果实",
    "Granivore": "种子",
    "Herbivore aquatic": "水生植物",
    "Herbivore terrestrial": "陆生植物",
    "Invertivore": "无脊椎动物",
    "Nectarivore": "花蜜",
    "Omnivore": "杂食",
    "Scavenger": "腐肉",
    "Vertivore": "脊椎动物",
    "Aerial": "空中活动",
    "Aquatic": "水中活动",
    "Generalist": "多种环境",
    "Insessorial": "栖枝活动",
    "Terrestrial": "地面活动",
}

def offline_guide(data,tax):
    traits=json.loads((CAT/"avonet_traits.json").read_text(encoding="utf-8"))
    photos=json.loads((CAT/"guide_photos.json").read_text(encoding="utf-8"))
    count=images=0
    for label in data:
        key=tax.get(label[1],{}).get("species_id")
        info=traits.get(key,{})
        row={k:VOCAB.get(v,v) for k,v in info.items()}
        if row:count+=1
        if key in photos:
            credit=photos[key]
            if (credit["license"] not in ("CC BY 4.0","CC0 1.0") or
                not all(credit.get(k) for k in ["credit","sourceUrl","licenseUrl"])):
                raise ValueError("Review guide photo attribution for "+key)
            photo="guide-"+key.lower().split("-")[-1]+".jpg"
            shutil.copyfile(CAT/"guide_images"/(key+".jpg"),A/photo)
            row["image"]=dict(credit,src=photo)
            images+=1
        if key:
            row["id"]=key
            row["order"]=tax[label[1]]["order"]
        label.append(row)
    print("AVONET rows",count,"attributed photos",images)

def stage():
    if not (CAT/"avilist_v2026_global.csv").is_file():
        raise RuntimeError("Set YUJI_CATALOG to the team's backend/config/catalog directory")
    if B.exists():
        shutil.rmtree(B)
    D.mkdir(exist_ok=True)
    shutil.copytree("web", A)
    for name in ("swan-ivory.png","swan-black.png","swan-cygnet.png"):
        shutil.copy(MP/"miniprogram/assets/companion"/name,A/name)
    for name in ("map-bookmark-gold","minus","plus","map-cluster"):
        shutil.copy(MP/("miniprogram/assets/icons/"+name+".png"),A/("geo-"+name+".png"))
    for name in ("count-frames.png","trip-dawn.jpg","trip-day.jpg","trip-dusk.jpg","trip-night.jpg"):
        shutil.copy(MP/("miniprogram/travel/assets/"+name),A/name)
    shutil.copy(MP/"miniprogram/assets/companion/warbler.png",A/"warbler.png")
    run("node","renderer/bundle.cjs",MP.resolve(),A.resolve())
    (B/"res/drawable-nodpi").mkdir(parents=True)
    (B/"res/values").mkdir()
    (B/"res/drawable").mkdir()
    shutil.copy("message_mark.xml",B/"res/drawable/message_mark.xml")
    shutil.copy("theme.xml", B/"res/values/theme.xml")
    icon = MP/"miniprogram/assets/brand/yuji.png"
    for dst in (A/"yuji.png", B/"res/drawable-nodpi/yuji.png"):
        shutil.copy(icon, dst)
    for name in ("mandarin-water", "common-kingfisher", "summer-palace", "honghu-lotus"):
        f = MP/("design/bundled-art/calendar-"+name+".jpg.b64")
        (A/(name+".jpg")).write_bytes(base64.b64decode(f.read_bytes()))
    for group,prefix in (("avatars","avatar-"),("frames","frame-")):
        for src in (MP/"miniprogram/assets"/group).iterdir():
            if src.suffix in (".jpg",".png"):
                shutil.copy(src,A/(prefix+src.name))
    for name in ("heart","heart-filled","collection","collection-filled","chat"):
        shutil.copy(MP/"miniprogram/assets/icons"/(name+".png"), A/("mini-"+name+".png"))
    photos = (MP/"miniprogram/services/calendar-photo-catalog.ts").read_text(encoding="utf8")
    credits = [p for p in json.loads(photos[photos.index("["):photos.rindex("]")+1]) if (A/(p["id"]+".jpg")).exists()]
    assert len(credits)==4
    (A/"photos.json").write_text(json.dumps(credits), encoding="utf8")
    coral = "https://raw.githubusercontent.com/google-coral/test_data/104342d2d3480b3e66203073dac24f4e2dbb4c41/"
    shutil.copy(fetch("detector.tflite",coral+"ssd_mobilenet_v1_coco_quant_postprocess.tflite","020d9f0a3e8b84e13cb1dbe70a756ef4dd5884bfc50e77f43c7bac84e791dd9d"),A)
    shutil.copy(fetch("bird.tflite",coral+"mobilenet_v2_1.0_224_inat_bird_quant.tflite","350fcd8cf1df1560060d464595dfed8b174b05792788052896004848d9ad04f9"),A)
    rows = fetch("birds.txt",coral+"inat_bird_labels.txt","a16108dfe3f8daff015b87a97ab6a17e717b9b1bccd719f6d8f747746d7b9277").read_text(encoding="utf8").splitlines()
    assert len(rows)==965 and rows[-1]=="background"
    with (CAT/"avilist_v2026_global.csv").open(encoding="utf8") as f:
        tax = {r['scientific_name']:r for r in csv.DictReader(f) if r['enabled']=="true"}
    with (CAT/"avilist_v2026_cn.csv").open(encoding="utf8") as f:
        china = [r["scientific_name"] for r in csv.DictReader(f) if r["enabled"]=="true"]
    names = [s.split(" (")[0] for s in rows[:-1]]
    def label(n, english):
        t = tax.get(n, {})
        return [t.get('common_name_zh') or english, n, english, t.get('family','')]
    data = [label(n,r[len(n)+2:-1]) for n,r in zip(names,rows)]
    data.extend(label(n,tax[n]['common_name_en']) for n in china if n in tax and n not in names)
    offline_guide(data,tax)
    (A/"birds.json").write_text(json.dumps(data,ensure_ascii=False), encoding="utf8")
    (A/"catalog.txt").write_bytes((CAT/"README.md").read_bytes())
    for name,sha in [("litert","fe78ecb1bc1588e08c4c80642f7e3fae1d1d4f1596bed7b698ba12a9c2fbe043"),
                     ("litert-api","4c8153d7f4d4da34994326bfe27d53b84e20d905d211031237e825c0cae50499")]:
        url = f"https://dl.google.com/dl/android/maven2/com/google/ai/edge/litert/{name}/1.2.0/{name}-1.2.0.aar"
        with zipfile.ZipFile(fetch(name+".aar",url,sha)) as z:
            (B/(name+".jar")).write_bytes(z.read("classes.jar"))
            (A/"apache.txt").write_bytes(z.read("LICENSE"))
            for p in z.namelist():
                if p.startswith("jni/") and p.endswith(".so"):
                    dst = B/"lib"/p[4:]
                    dst.parent.mkdir(exist_ok=True,parents=True)
                    dst.write_bytes(z.read(p))
    print("Model labels",len(names),"Manual catalogue incl. model",len(data))

def build():
    # A preview signed by a different test key must not evict a user's installed pilot.
    manifest = Path("AndroidManifest.xml")
    sources = sorted(Path("src").glob("*.java"))
    variants = {"1": ("preview", "预览"), "lab": ("lab", "联调"), "field": ("field", "试用"), "move": ("move", "迁移"), "rescue": ("rescue", "留存"), "grove": ("grove", "林野")}
    variant = os.environ.get("YUJI_PREVIEW")
    if variant in variants:
        suffix, label = variants[variant]
        extra = B/"preview"
        extra.mkdir(exist_ok=True)
        for source in [manifest,Path("src/Transfers.java")]:
            text = source.read_text(encoding="utf-8")
            if "cn.yuji.field.studio" not in text:
                raise ValueError("Review the preview package and provider before building")
            target = extra/source.name
            target.write_text(text.replace("cn.yuji.field.studio","cn.yuji.field.studio."+suffix)
                              .replace("羽迹 · 手帐","羽迹 · "+label),encoding="utf-8")
        manifest=extra/manifest.name
        sources[sources.index(Path("src/Transfers.java"))]=extra/"Transfers.java"
    run(bt/"aapt2","compile","--dir",B/"res","-o",B/"res.zip")
    run(bt/"aapt2","link","-I",jar,"--manifest",manifest,"-A",A,"-o",B/"base.apk",B/"res.zip")
    libs = sorted(B.glob("*.jar"))
    classes = B/"classes"
    classes.mkdir()
    run("java","-m","jdk.compiler/com.sun.tools.javac.Main","-encoding","UTF-8","-source","8","-target","8",
        "-bootclasspath",str(bt/"core-lambda-stubs.jar")+os.pathsep+str(jar),"-cp",os.pathsep.join(map(str,libs)),"-d",classes,*sources)
    run(bt/"d8","--min-api","28","--lib",jar,"--output",B,*libs,*sorted(classes.rglob("*.class")))
    with zipfile.ZipFile(B/"base.apk","a",zipfile.ZIP_DEFLATED) as z:
        for f in [B/"classes.dex",*sorted((B/"lib").rglob("*.so"))]:
            z.write(f,f.relative_to(B).as_posix())
    run(bt/"zipalign","-f","-P","16","4",B/"base.apk",B/"aligned.apk")
    key = Path(os.getenv("YUJI_KEY_DIR",str(Path.home()/".yuji-field-test")))
    key.mkdir(mode=0o700, parents=True,exist_ok=True)
    ks, pw = key/"pilot.jks", key/"pass"
    if not ks.exists() and not pw.exists():
        with pw.open("x") as f:
            pw.chmod(0o600)
            f.write(secrets.token_hex(24))
        run("keytool","-genkeypair","-keystore",ks,"-storepass:file",pw,"-keypass:file",pw,
            "-alias","pilot","-keyalg","RSA","-keysize","3072","-validity","3650","-dname","CN=Yuji Android Internal Test")
    out = B/"Yuji-0.5.29.apk"
    run(bt/"apksigner","sign","--ks",ks,"--ks-pass","file:"+str(pw),"--v4-signing-enabled","false","--out",out,B/"aligned.apk")
    run(bt/"apksigner","verify","--verbose","--print-certs",out)
    run(bt/"zipalign","-c","-P","16","4",out)
    print(out,hashlib.sha256(out.read_bytes()).hexdigest())
if __name__=="__main__":
    stage()
    build()
