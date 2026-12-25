import json
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from bird_business.app import create_app
from bird_business.config import BusinessSettings
from bird_business.import_community import DATASET, snapshot


@pytest.fixture
def field(tmp_path):
    settings = BusinessSettings(
        database_path=tmp_path / "test.sqlite",
        api_keys="local-reviewer",
        allow_anonymous=False,
        mobile_signing_key="a" * 64,
    )
    app = create_app(settings)
    with TestClient(app) as client:
        users = [
            {"Authorization": "Bearer " + app.state.auth.issue(name)}
            for name in ("observer", "reader", "other")
        ]
        yield client, users, {"X-API-Key": "local-reviewer"}, app.state.community


ROOT = "/api/v1/community"
MAP = "/api/v1/map/observations"
OBS = "/api/v2/observations"


def test_recorded_library_requires_enabled_species_and_public_records(field):
    client, _, _, store = field
    route = "/api/v1/species/library/recorded"
    supported, pending, disabled = list(store.guide_orders)[:3]
    del store.guide_orders[disabled]
    with store.transaction() as db:
        db.execute("INSERT INTO sightings VALUES('private','owner','ref','{}','today')")
        db.executemany(
            "INSERT INTO publications(id,owner,channel,sighting,status,display,species,day,created) "
            "VALUES(?,'owner',?,?,?,'{}',?,'','today')",
            [
                ("map1", "map", "shared", "approved", supported),
                ("post1", "post", "shared", "approved", supported),
                ("map2", "map", None, "approved", supported),
                ("pending", "post", None, "pending", pending),
                ("old", "map", None, "approved", disabled),
            ],
        )
    (bird,) = client.get(route).json()["items"]
    assert (bird["id"], bird["records"], bird["order"]) == (supported, 2, store.guide_orders[supported])
    assert client.get("/api/v1/species/" + supported).json()["order"] == bird["order"]
    with store.transaction() as db:
        db.execute("UPDATE publications SET status='withdrawn' WHERE species=?", (supported,))
    assert client.get(route).json()["items"] == []


def test_gallery_validates_ownership_and_serves_every_approved_image_in_order(field):
    client, (author, reader, _), staff, _store = field
    assert client.get(ROOT + "/capabilities").json() == {
        "conversationMedia": 1,
        "mediaStudio": 1,
        "messageReplies": 1,
        "messageReactions": 1,
        "chatThumbnails": 1,
        "typedForwardCards": 2,
        "mapSelectedLocation": 1,
        "dailyCheckIn": 1,
        "groupMessagePreview": 1,
        "groupAvatars": 1,
        "groupEvents": 1,
        "groupRename": 1,
        "replyMedia": 1,
        "postAuthorBio": 1,
        "postGallery": 1,
        "postClips": 0,
        "bookPosts": 1,
        "maxImages": 9,
        "maxJournals": 3,
    }

    def upload(color, who):
        data = BytesIO()
        Image.new("RGB", (40, 30), color).save(data, "PNG")
        response = client.post(ROOT + "/media", headers=who, files={"file": ("bird.png", data.getvalue())})
        assert response.status_code == 201
        return response.json()["id"]

    first, second, foreign = upload("red", author), upload("green", author), upload("blue", reader)
    images = [
        {"media": first},
        {"media": second, "kind": "journal", "label": "手帐", "manual_camera": {"iso": "100"}},
    ]
    payload = {
        "channels": ["post"],
        "body": "请帮忙鉴定",
        "share_photo": True,
        "identification_help": True,
        "media": first,
        "gallery": images,
    }

    def preview(**changes):
        return client.post(ROOT + "/previews", headers=author, json={**payload, **changes})

    assert preview(gallery=[*images, {"media": foreign}]).status_code == 404
    assert preview(gallery=images * 5).status_code == 422
    assert preview(media=second, gallery=[images[1]] * 4).status_code == 422
    assert preview(media=second).status_code == preview(share_photo=False).status_code == 422
    hidden = preview().json()["display"]["post"]["gallery"]
    assert all(item["camera"] == item["manualCamera"] == {} and "media" not in item for item in hidden)
    prepared = preview(share_camera=True).json()
    assert prepared["display"]["post"]["identificationHelp"]
    record = client.post(ROOT + "/publications", headers=author, json={"preview": prepared["id"]}).json()[
        "items"
    ][0]["id"]
    path = ROOT + "/publications/" + record
    assert client.get(path + "/photos/1").status_code == 404
    review = ROOT + "/moderation/" + record + "/photo"
    assert not client.get(review, params={"index": 1}, headers=reader).is_success
    expected = [client.get(review, headers=staff, params={"index": index}).content for index in (0, 1)]
    assert expected[0] != expected[1]
    assert client.post(ROOT + "/moderation/" + record, headers=staff, json={"status": "approved"}).is_success
    detail = client.get(path).json()
    assert detail["gallery"] == client.get(ROOT + "/posts").json()["items"][0]["gallery"]
    assert [item["kind"] for item in detail["gallery"]] == ["photo", "journal"]
    assert detail["gallery"][1]["manualCamera"] == {"iso": "100"}
    assert all("media" not in item for item in detail["gallery"])
    assert [client.get(item["image"]).content for item in detail["gallery"]] == expected
    assert client.get(detail["image"]).content == expected[0]
    assert client.get(path + "/photos/-1").status_code == client.get(path + "/photos/2").status_code == 404
    assert client.delete(path, headers=author).is_success
    assert all(client.get(item["image"]).status_code == 404 for item in detail["gallery"])


def test_unknown_bird_poll_votes_replies_result_and_author_feedback(field):
    client, (author, reader, other), staff, _store = field
    first, second = [row["id"] for row in client.get("/api/v1/species", params={"limit": 2}).json()["items"]]
    draft = {"body": "在芦苇里看见的是什么鸟？", "channels": ["post"], "identification_help": True}
    assert (
        client.post(ROOT + "/previews", headers=author, json={**draft, "species": first}).status_code == 422
    )

    def publish(payload):
        preview = client.post(ROOT + "/previews", headers=author, json=payload).json()
        assert bool(preview["display"]["post"].get("identificationHelp")) == payload["identification_help"]
        response = client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]})
        assert response.status_code == 201
        return response.json()["items"][0]["id"]

    record = publish(draft)
    path = ROOT + "/publications/" + record

    def choose(species, user=reader, action="vote"):
        return client.put(path + "/identification/" + action, headers=user, json={"species": species})

    def approve(post):
        response = client.post(ROOT + "/moderation/" + post, headers=staff, json={"status": "approved"})
        assert response.status_code == 200

    def updates(user):
        return client.get(ROOT + "/activity", headers=user).json()["identifications"]

    assert choose(first).status_code == 404
    approve(record)
    ordinary = publish({**draft, "identification_help": False})
    approve(ordinary)
    assert (
        client.put(
            ROOT + "/publications/" + ordinary + "/identification/vote",
            headers=reader,
            json={"species": first},
        ).status_code
        == 404
    )
    assert choose("unknown-species").status_code == 404
    assert choose(first, author, "resolve").status_code == 404
    assert not updates(author)
    assert choose(first).json()["total"] == choose(first).json()["total"] == 1
    assert choose(second).json()["mine"] == second
    reply = {"body": "翼上有白斑", "species": first, "reference": "wing", "identification_vote": True}
    sent = client.post(path + "/replies", headers=other, json=reply)
    assert sent.status_code == 201 and sent.json()["status"] == "pending"
    assert client.post(path + "/replies", headers=other, json=reply).json() == sent.json()
    detail = client.get(path).json()
    assert not detail["replies"] and not detail["poll"]["mine"] and not detail["poll"]["result"]
    assert {item["id"]: item["votes"] for item in detail["poll"]["candidates"]} == {first: 1, second: 1}
    assert choose(first, other, "resolve").status_code == 404
    result = choose(first, author, "resolve").json()
    assert result["result"]["id"] == first and result["total"] == 2
    assert choose(first, author, "resolve").json() == result
    assert choose(second, author, "resolve").status_code == choose(second).status_code == 409
    assert (
        client.post(path + "/replies", headers=reader, json={**reply, "reference": "late"}).status_code == 409
    )
    assert updates(author)[0]["poll"] == result and not updates(other)
    posts = {row["id"]: row for row in client.get(ROOT + "/posts").json()["items"]}
    assert posts[record]["poll"] == client.get(path).json()["poll"] and "poll" not in posts[ordinary]
    assert client.delete(path, headers=author).is_success
    assert not updates(author) and choose(first).status_code == 404


def test_ballot_retraction_only_removes_the_current_members_vote_and_is_idempotent(field):
    client, (author, reader, other), staff, _store = field
    first, second = [row["id"] for row in client.get("/api/v1/species", params={"limit": 2}).json()["items"]]
    preview = client.post(
        ROOT + "/previews",
        headers=author,
        json={"body": "这是什么鸟？", "channels": ["post"], "identification_help": True},
    ).json()
    record = client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]}).json()[
        "items"
    ][0]["id"]
    client.post(ROOT + "/moderation/" + record, headers=staff, json={"status": "approved"})
    path = ROOT + "/publications/" + record + "/identification/"
    assert client.put(path + "vote", headers=reader, json={"species": first}).status_code == 200
    assert client.put(path + "vote", headers=other, json={"species": second}).status_code == 200
    assert client.delete(path + "vote").status_code == 401
    result = client.delete(path + "vote", headers=reader)
    assert result.status_code == 200
    assert result.json()["mine"] is None and result.json()["total"] == 1
    assert result.json()["candidates"] == [
        {"id": second, "name": result.json()["candidates"][0]["name"], "votes": 1}
    ]
    assert client.delete(path + "vote", headers=reader).json() == result.json()
    assert client.get(ROOT + "/publications/" + record, headers=other).json()["poll"]["mine"] == second
    assert client.put(path + "vote", headers=reader, json={"species": first}).json()["total"] == 2
    assert client.put(path + "resolve", headers=author, json={"species": second}).status_code == 200
    assert client.delete(path + "vote", headers=reader).status_code == 409
    assert client.get(ROOT + "/publications/" + record).json()["poll"]["total"] == 2


def test_retraction_hides_non_polls_hidden_posts_and_blocked_relationships(field):
    client, (author, reader, _), staff, _store = field
    species = client.get("/api/v1/species", params={"limit": 1}).json()["items"][0]["id"]
    for help_requested in (False, True):
        preview = client.post(
            ROOT + "/previews",
            headers=author,
            json={"body": "看见一只鸟", "channels": ["post"], "identification_help": help_requested},
        ).json()
        record = client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]}).json()[
            "items"
        ][0]["id"]
        path = ROOT + "/publications/" + record + "/identification/vote"
        assert client.delete(path, headers=reader).status_code == 404
        client.post(ROOT + "/moderation/" + record, headers=staff, json={"status": "approved"})
        if not help_requested:
            assert client.delete(path, headers=reader).status_code == 404
            continue
        assert client.put(path, headers=reader, json={"species": species}).status_code == 200
        author_id = client.get(ROOT + "/me", headers=author).json()["id"]
        assert client.put(ROOT + "/blocks/" + author_id, headers=reader).status_code == 200
        assert client.delete(path, headers=reader).status_code == 404


def test_my_posts_and_bookmarks_include_the_same_reaction_counts_and_poll_as_feed(field):
    client, (author, reader, _), staff, _store = field
    species = client.get("/api/v1/species", params={"limit": 1}).json()["items"][0]["id"]
    preview = client.post(
        ROOT + "/previews",
        headers=author,
        json={"body": "一起辨鸟", "channels": ["post"], "identification_help": True},
    ).json()
    record = client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]}).json()[
        "items"
    ][0]["id"]
    client.post(ROOT + "/moderation/" + record, headers=staff, json={"status": "approved"})
    path = ROOT + "/publications/" + record
    assert (
        client.put(path + "/identification/vote", headers=reader, json={"species": species}).status_code
        == 200
    )
    assert client.put(path + "/like", headers=reader).status_code == 200
    assert client.put(path + "/bookmark", headers=reader).status_code == 200
    feed = next(
        row for row in client.get(ROOT + "/posts", headers=reader).json()["items"] if row["id"] == record
    )
    saved = next(
        row for row in client.get(ROOT + "/bookmarks", headers=reader).json()["items"] if row["id"] == record
    )
    mine = next(
        row for row in client.get(ROOT + "/mine", headers=author).json()["items"] if row["id"] == record
    )
    assert saved["poll"] == feed["poll"] and saved["reactions"] == feed["reactions"]
    assert mine["likes"] == saved["likes"] == 1
    assert mine["poll"]["total"] == 1 and mine["poll"]["owner"] is True
    assert client.get(ROOT + "/mine").status_code == client.get(ROOT + "/bookmarks").status_code == 401


def test_shared_photo_settings_are_allowlisted_and_standalone_posts_require_camera_consent(field):
    client, (author, _, _), _, _ = field
    buffer = BytesIO()
    exif = Image.Exif()
    exif[271], exif[272] = "Sony", "ILCE-7M4"
    exif[34665] = {
        42036: "FE 200-600mm",
        34855: 800,
        33434: 0.0005,
        33437: 6.3,
        37386: 600,
        41987: 0,
        37380: -0.33,
        37383: 3,
        37385: 0,
        42033: "private-camera-serial",
    }
    Image.new("RGB", (600, 400)).save(buffer, "JPEG", exif=exif)
    upload = client.post(ROOT + "/media", headers=author, files={"file": ("bird.jpg", buffer.getvalue())})
    assert upload.status_code == 201
    photo = upload.json()
    camera = photo["camera"]
    assert camera["resolution"] == "600 × 400 px"
    assert camera["lens"] == "FE 200-600mm"
    assert camera["whiteBalance"] == "AWB"
    assert camera["exposureBias"] == "-0.33 EV"
    assert camera["metering"] == "点测光" and camera["flash"] == "未闪光"
    assert "focusMode" not in camera and "private-camera-serial" not in str(camera)
    for share in (False, True):
        preview = client.post(
            ROOT + "/previews",
            headers=author,
            json={
                "body": "观察",
                "channels": ["post"],
                "media": photo["id"],
                "share_photo": True,
                "share_camera": share,
            },
        )
        assert preview.status_code == 200
        assert preview.json()["display"]["post"]["camera"] == (camera if share else {})


def test_malformed_or_unknown_exif_numbers_remain_unknown():
    from bird_business.community import capture_number

    for value in (None, "invalid", float("nan"), float("inf")):
        assert capture_number({37380: value}, 37380) is None
    assert capture_number({}, 37380) is None
    assert capture_number({37380: 0}, 37380) == 0


def test_field_guide_matches_photo_traits_and_caches_misses(field, monkeypatch):
    client, _, _, store = field
    species = "/api/v1/species/avibase-C22FBF8D"
    guide = client.get(species + "/guide").json()["guide"]
    assert "栗色" in guide["mark"] and len(guide["fields"]) == 7
    assert guide["photo"]["credit"] and guide["photo"]["licenseUrl"].startswith(
        "https://creativecommons.org/"
    )
    assert client.get(species + "/reference").json()["photo"] == guide["photo"]
    if guide["photo"].get("id"):
        photo_bytes = BytesIO()
        Image.new("RGB", (12, 8)).save(photo_bytes, "JPEG")
        monkeypatch.setattr("bird_business.guide_api.entry_image", lambda entry: photo_bytes.getvalue())
    assert Image.open(BytesIO(client.get(species + "/photo").content)).format == "JPEG"
    assert client.get("/api/v1/species/unlisted/guide").status_code == 404
    from bird_business.field_guide import read_data

    seed = read_data(store.catalog_dir / "guide_photos.json")
    galleries = read_data(store.catalog_dir / "guide_gallery.json")
    encyclopedia = read_data(store.catalog_dir / "guide_wikimedia.json")
    with store.transaction() as database:
        unseeded = next(
            row[0]
            for row in database.execute("SELECT id FROM taxa")
            if row[0] not in seed and row[0] not in galleries and row[0] not in encyclopedia
        )
    calls = []
    monkeypatch.setattr("bird_business.guide_api.fetch_reference", lambda name: calls.append(name))
    for _ in range(2):
        assert client.get("/api/v1/species/" + unseeded + "/reference").json() == {"photo": None}
    assert len(calls) == 1


def test_species_gallery_cover_matches_attribution_and_rejects_unrelated_photo(field, tmp_path):
    client, _, _, store = field
    store.catalog_dir = tmp_path
    first, other = list(store.guide_orders)[:2]
    root = "/api/v1/species/" + first
    photos = [
        {"id": str(index), "ext": "jpg", "credit": "Birdwatcher " + str(index), "license": "CC BY 4.0"}
        for index in (101, 102)
    ]
    (tmp_path / "guide_gallery.json").write_text(json.dumps({first: photos}))
    store.gallery_dir.mkdir()
    for photo in photos:
        Image.new("RGB", (8, 10), (int(photo["id"]), 90, 42)).save(store.gallery_dir / (photo["id"] + ".jpg"))
    guide = client.get(root + "/guide").json()["guide"]
    assert [photo["credit"] for photo in guide["photos"]] == ["Birdwatcher 101", "Birdwatcher 102"]
    assert guide["photos"][0] == guide["photo"] == client.get(root + "/reference").json()["photo"]
    assert client.get(root + "/photo").content == client.get(root + "/photos/101").content
    assert Image.open(BytesIO(client.get(root + "/photos/102").content)).size == (8, 10)
    assert client.get(f"/api/v1/species/{other}/photos/101").status_code == 404


def test_showcase_rechecks_signed_approved_works_on_save_and_read(field):
    client, (author, viewer, _), _, store = field
    owner = client.put(
        ROOT + "/account", headers=author, json={"handle": "finch1", "nickname": "林雀"}
    ).json()["id"]
    with store.transaction() as db:
        for post, member, status in [
            ("good", owner, "approved"),
            ("anon", None, "approved"),
            ("hidden", owner, "pending"),
        ]:
            db.execute(
                "INSERT INTO publications(id,owner,channel,status,display,species,day,created) "
                "VALUES(?,?,'post',?,?,'','','2026-11-28')",
                (post, owner, status, json.dumps({"memberId": member, "title": "观察", "media": "photo"})),
            )
    path = ROOT + "/account/showcase"
    for record in ("anon", "hidden", "missing"):
        assert client.put(path, headers=author, json={"works": [record]}).status_code == 409
    layout = {"cover": "good", "works": ["good"], "theme": "lake", "tags": ["鸟类摄影"], "status": "整理手帐"}
    assert client.put(path, headers=author, json=layout).is_success
    with store.transaction() as db:
        expires = db.execute("SELECT expires FROM profile_showcases WHERE member=?", (owner,)).fetchone()[0]
    assert client.put(path, headers=author, json={**layout, "theme": "sunset"}).is_success
    with store.transaction() as db:
        row = db.execute("SELECT expires FROM profile_showcases WHERE member=?", (owner,)).fetchone()
        assert row[0] == expires
    profile = ROOT + "/members/" + owner
    assert client.get(profile, headers=viewer).json()["showcase"]["items"][0]["id"] == "good"
    with store.transaction() as db:
        db.execute("UPDATE publications SET status='withdrawn' WHERE id='good'")
        db.execute("UPDATE profile_showcases SET expires='2000-01-01'")
    card = client.get(profile, headers=viewer).json()["showcase"]
    assert card["items"] == [] and card["coverImage"] == ""
    assert card["layout"]["cover"] is None and card["layout"]["status"] == ""


def test_server_cover_catalogue_and_visitor_view(field):
    client, (author, visitor, _), _, _store = field
    account = {"handle": "cover1", "nickname": "山雀"}
    owner = client.put(ROOT + "/account", headers=author, json=account).json()
    profile = ROOT + "/members/" + owner["id"]
    presets = client.get(profile, headers=author).json()["coverPresets"]
    assert len(presets) == len({preset["id"] for preset in presets}) == 7
    for preset in presets:
        for size in ("thumb", "image"):
            response = client.get(preset[size])
            assert response.status_code == 200 and response.headers["content-type"] == "image/jpeg"
            with Image.open(BytesIO(response.content)) as photo:
                assert not photo.getexif()
                if size == "thumb":
                    assert photo.size == (240, 180)
                else:
                    assert photo.size == (1200, 648)
    chosen = presets[0]
    path = ROOT + "/account/showcase"
    assert client.put(path, headers=author, json={"landscape": chosen["id"], "focus": 68}).is_success
    visible = client.get(profile, headers=visitor).json()["showcase"]
    assert visible["coverImage"] == chosen["image"] and visible["layout"]["focus"] == 68
    assert client.put(path, headers=author, json={"landscape": "unknown"}).status_code == 422
    assert client.get(ROOT + "/publications/profile-covers/unknown/cover.jpg").status_code == 404
    assert client.put(path, headers=author, json={"landscape": "waterside"}).json()["coverImage"] == ""


def test_album_cover_is_saved_atomically_and_respects_profile_access(field):
    client, (author, visitor, _), _, store = field
    account = client.put(ROOT + "/account", headers=author, json={"handle": "album1", "nickname": "林雀"})
    owner = account.json()["id"]
    endpoint = ROOT + "/account/showcase"

    def upload(color, layout=None):
        image = BytesIO()
        Image.new("RGB", (40, 30), color).save(image, "PNG")
        return client.post(
            endpoint + "/cover",
            headers=author,
            files={"file": ("bird.png", image.getvalue())},
            data={"layout": json.dumps(layout or {"tags": ["湿地观鸟"]})},
        )

    added = upload("red")
    assert added.status_code == 201
    first = added.json()["coverImage"]
    assert client.get(ROOT + "/members/" + owner, headers=visitor).json()["showcase"]["coverImage"] == first
    photo = client.get(first, headers=visitor)
    assert photo.headers["content-type"] == "image/jpeg"
    assert Image.open(BytesIO(photo.content)).size == (40, 30)
    assert client.get(first).status_code == 401
    assert client.put(ROOT + "/blocks/" + owner, headers=visitor).is_success
    assert client.get(first, headers=visitor).status_code == 404
    assert upload("blue", {"works": ["missing"]}).status_code == 409
    assert client.get(first, headers=author).content == photo.content
    assert client.put(endpoint, headers=author, json={**added.json()["layout"], "focus": 70}).is_success
    second = upload("blue").json()["coverImage"]
    assert first != second and client.get(first, headers=author).status_code == 404
    assert client.put(endpoint, headers=author, json={"landscape": "waterside"}).is_success
    assert client.get(second, headers=author).status_code == 404
    with store.transaction() as db:
        assert not db.execute("SELECT 1 FROM profile_covers").fetchone()
        assert not db.execute("SELECT 1 FROM publications").fetchone()


def test_registered_friends_inbox_and_privacy(field):
    client, (author, reader, outsider), staff, _store = field

    def call(method, path, who=author, payload=None, status=200):
        response = client.request(method, ROOT + path, headers=who, json=payload)
        assert response.status_code == status, response.text
        return response.json()

    first = call("GET", "/account")
    assert first["profile"] is None
    settings = {"handle": "Tit001", "nickname": "山雀", "bookmarks": "friends", "discoverable": True}
    author_id = call("PUT", "/account", author, settings)["id"]
    assert author_id == first["id"]
    call("PUT", "/account", reader, {**settings, "handle": "tit001"}, 409)
    reader_id = call("PUT", "/account", reader, {"handle": "owl002", "nickname": "猫头鹰"})["id"]
    call("PUT", "/account", outsider, {"handle": "hide003", "nickname": "不参与搜索", "discoverable": False})
    assert call("GET", "/members?q=tit001", reader)["items"][0]["nickname"] == "山雀"
    assert not call("GET", "/members?q=hide003")["items"]

    def publish(anonymous):
        preview = call(
            "POST", "/previews", author, {"body": "公开观察", "channels": ["post"], "anonymous": anonymous}
        )
        post = call("POST", "/publications", author, {"preview": preview["id"]}, 201)["items"][0]["id"]
        call("POST", "/moderation/" + post, staff, {"status": "approved"})
        return post

    publication = publish(False)
    publish(True)
    call("PUT", "/publications/" + publication + "/bookmark")
    page = "/members/" + author_id
    assert [post["id"] for post in call("GET", page, reader)["posts"]] == [publication]
    assert not call("GET", page, reader)["showBookmarks"]
    request = "/friends/" + reader_id
    respond = "/friends/" + author_id
    payload = {"body": "一起去观鸟吗？", "reference": "hello"}
    call("POST", "/messages/" + reader_id, author, payload, 403)
    call("PUT", request + "/request")
    call("PUT", request + "/accept", status=409)
    assert call("GET", "/friends", reader)["items"][0]["relationship"] == "incoming"
    call("PUT", respond + "/decline", reader)
    call("PUT", request + "/request")
    call("PUT", request + "/cancel")
    call("PUT", request + "/request")
    call("PUT", respond + "/accept", reader)
    assert call("GET", page, reader)["bookmarks"][0]["id"] == publication
    assert not call("GET", page, outsider)["showBookmarks"]
    sent = call("POST", "/messages/" + reader_id, author, payload, 201)["id"]
    assert call("POST", "/messages/" + reader_id, author, payload, 201)["id"] == sent
    assert not call("GET", "/messages/" + author_id, outsider)["items"]
    assert call("GET", "/inbox", reader)["items"][0]["unread"] == 1
    call("PUT", "/account", author, {**settings, "avatar": "bird-owlet"})
    for frame in ("egret", ""):
        call("PUT", "/account/showcase", author, {"frame": frame})
        friend = call("GET", "/friends", reader)["items"][0]
        sender = call("GET", "/inbox", reader)["items"][0]["profile"]
        for card in (friend, sender):
            assert card["avatar"] == "bird-owlet"
            assert card["frame"] == frame
    call("PUT", "/messages/" + author_id + "/read/" + sent, outsider, status=404)
    call("PUT", "/messages/" + author_id + "/read/" + sent, reader)
    assert call("GET", "/inbox", reader)["items"][0]["unread"] == 0
    call("POST", "/reports/" + sent, reader, {"reason": "测试举报"})
    assert call("GET", "/moderation", staff)["reports"][0]["reportedMessage"] == payload["body"]
    call("POST", "/moderation/" + sent, staff, {"status": "rejected"})
    assert "移除" in call("GET", "/messages/" + author_id, reader)["items"][0]["body"]
    call("PUT", request + "/remove")
    assert not call("GET", page, reader)["showBookmarks"]
    call("PUT", request + "/request")
    call("PUT", "/blocks/" + author_id, reader)
    assert call("GET", "/blocks", reader)["items"][0]["id"] == author_id
    assert not call("GET", "/friends")["items"] and not call("GET", "/inbox", reader)["items"]
    assert not call("GET", "/members?q=owl002")["items"]
    call("GET", page, reader, status=404)
    call("PUT", request + "/request", status=404)
    call("DELETE", "/blocks/" + author_id, reader)
    assert call("GET", page, reader)["relationship"] == "none"


def test_group_invite_consent_membership_and_history(field):
    client, users, _staff, _store = field

    def call(method, path, who=0, payload=None, status=200):
        response = client.request(method, ROOT + path, headers=users[who], json=payload)
        assert response.status_code == status, response.text
        return response.json()

    ids = [
        call("PUT", "/account", index, {"nickname": "鸟友", "handle": f"group{index}"})["id"]
        for index in range(3)
    ]
    group = {"name": "清晨观鸟", "reference": "new"}
    room = "/groups/" + call("POST", "/groups", 0, group, 201)["id"]
    assert room.endswith(call("POST", "/groups", 0, group, 201)["id"])
    invite = room + "/invites/" + ids[1]
    call("PUT", invite, status=403)
    call("PUT", "/friends/" + ids[1] + "/request")
    call("PUT", "/friends/" + ids[0] + "/accept", 1)
    call("PUT", invite)
    invite_row = call("GET", "/groups", 1)["items"][0]
    assert invite_row["state"] == "invited" and "lastMessage" not in invite_row
    call("GET", room, 1, status=404)
    call("PUT", room + "/membership/decline", 1)
    assert not call("GET", "/groups", 1)["items"]
    call("PUT", invite)
    call("POST", room + "/messages", 0, {"body": "入群前", "reference": "old"}, 201)
    call("PUT", room + "/membership/accept", 1)
    assert not call("GET", room, 1)["items"]
    assert call("GET", "/groups", 1)["items"][0]["lastMessage"] is None
    message = {"body": "明早去观鸟", "reference": "greeting"}
    sent = call("POST", room + "/messages", 0, message, 201)["id"]
    assert sent == call("POST", room + "/messages", 0, message, 201)["id"]
    preview = call("GET", "/groups", 1)["items"][0]
    assert preview["unread"] == 1 and preview["lastMessage"]["body"] == "明早去观鸟"
    assert preview["lastMessage"]["sender"] == ids[0] and preview["memberCount"] == 2
    call("PUT", room + "/read/" + sent, 1)
    assert call("GET", "/groups", 1)["items"][0]["unread"] == 0
    call("GET", room, 2, status=404)
    call("POST", room + "/messages", 2, message, 404)
    call("PUT", room + "/membership/disband", 1, status=409)
    call("POST", "/reports/" + sent, 2, {"reason": "越权"}, 404)
    call("POST", "/reports/" + sent, 1, {"reason": "测试"})
    call("PUT", room + "/membership/leave", 1)
    call("GET", room, 1, status=404)
    call("PUT", room + "/membership/disband")
    assert not call("GET", "/groups")["items"]


def test_recognition_to_map_and_withdrawal(field):
    client, (author, reader, _), staff, _store = field
    species = client.get("/api/v1/species", params={"q": "树麻雀"}).json()["items"][0]["id"]
    point = {"latitude": 39.91471, "longitude": 116.39937, "system": "GCJ-02"}
    buffer = BytesIO()
    exif = Image.Exif()
    exif[272] = "Field Camera"
    Image.new("RGB", (40, 30)).save(buffer, "JPEG", exif=exif)
    media = client.post(
        ROOT + "/media", headers=author, files={"file": ("bird.jpg", buffer.getvalue())}
    ).json()
    assert media["camera"]["model"] == "Field Camera"
    observation = {
        "reference": "photo1",
        "analysis": "analysis1",
        "target": 1,
        "species": species,
        "date": "2026-11-12",
        "time": "09:15",
        "point": point,
        "place": "private site",
        "media": media["id"],
    }
    assert client.post(OBS, headers=reader, json=observation).status_code == 404
    record = client.post(OBS, headers=author, json=observation).json()["id"]
    assert client.post(OBS, headers=author, json=observation).json()["id"] == record
    assert client.get(MAP + "/" + record, headers=reader).status_code == 404
    assert client.get(OBS + "/" + record + "/photo", headers=reader).status_code == 404
    owned = client.get(MAP + "/" + record, headers=author).json()
    assert (owned["visibility"], owned["media"], owned["time"]) == ("private", media["id"], "09:15")
    private_image = client.get(OBS + "/" + owned["id"] + "/photo", headers=author)
    assert private_image.status_code == 200 and private_image.headers["content-type"] == "image/jpeg"
    with Image.open(BytesIO(private_image.content)) as decoded:
        decoded.load()
        assert decoded.size == (40, 30)
    assert client.get(MAP, headers=author).json()["items"][0]["displayLocation"]["latitude"] == 39.91471
    preview = client.post(
        ROOT + "/previews",
        headers=author,
        json={
            "sighting": record,
            "channels": ["map", "post"],
            "share_photo": True,
            "share_date": True,
            "share_camera": True,
        },
    ).json()
    assert preview["display"]["post"]["displayLocation"] is None
    assert preview["display"]["map"]["displayLocation"]["latitude"] == 39.9
    publications = client.post(
        ROOT + "/publications", headers=author, json={"preview": preview["id"]}
    ).json()["items"]
    retry = client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]}).json()
    assert {row["id"] for row in retry["items"]} == {row["id"] for row in publications}
    assert not client.get(MAP, headers=reader).json()["items"]
    assert not client.get(ROOT + "/posts").json()["items"]
    assert client.get(ROOT + "/moderation", headers=reader).status_code == 403
    for item in publications:
        resource = ROOT + "/publications/" + item["id"]
        assert client.get(resource + "/photo").status_code == 404
        assert client.post(
            ROOT + "/moderation/" + item["id"], headers=staff, json={"status": "approved"}
        ).is_success
        public = client.get(resource, headers=reader).json()
        assert not public["ownedSighting"] and public["memberId"] is None
        assert "private site" not in str(public) and "39.91471" not in str(public)
        assert not Image.open(BytesIO(client.get(public["image"]).content)).getexif()
    post = next(item["id"] for item in publications if item["channel"] == "post")
    pin = next(item["id"] for item in publications if item["channel"] == "map")
    assert client.get(ROOT + "/publications/" + post, headers=reader).json()["related"]["id"] == pin
    assert client.get("/api/v1/species/" + species).json()["records"]
    assert client.put(ROOT + "/publications/" + post + "/bookmark", headers=reader).is_success
    assert client.get(ROOT + "/bookmarks", headers=reader).json()["items"][0]["id"] == post
    reply = client.post(
        ROOT + "/publications/" + post + "/replies",
        headers=reader,
        json={"body": "根据嘴形建议这个种", "species": species, "reference": "r1"},
    ).json()["id"]
    assert client.post(ROOT + "/moderation/" + reply, headers=staff, json={"status": "approved"}).is_success
    assert client.post(OBS + "/" + record + "/adopt", headers=author, json={"reply": reply}).is_success
    assert client.get(ROOT + "/me", headers=author).json()["badges"]
    places = client.get("/api/v1/species/" + species + "/places").json()
    assert (places["placeCount"], places["recordCount"]) == (1, 1)
    assert places["items"][0]["displayLocation"]["latitude"] == 39.9
    assert client.delete(ROOT + "/publications/" + pin, headers=reader).status_code == 404
    assert client.delete(ROOT + "/publications/" + pin, headers=author).is_success
    assert client.get(ROOT + "/publications/" + pin + "/photo").status_code == 404
    assert not client.get(MAP, headers=reader).json()["items"]
    assert client.get(ROOT + "/posts").json()["items"][0]["id"] == post
    assert client.get("/api/v1/species/" + species + "/places").json()["placeCount"] == 0


def test_private_update_invalidates_unused_preview(field):
    client, (author, other, _), _, _store = field
    payload = {"reference": "frame1", "note": "first"}
    route = OBS + "/by-reference/frame1"
    original = client.put(route, headers=author, json=payload).json()["id"]
    preview = client.post(
        ROOT + "/previews", headers=author, json={"sighting": original, "channels": ["post"]}
    ).json()
    payload["note"] = "corrected"
    assert client.put(route, headers=author, json=payload).json()["id"] == original
    assert client.put(route, headers=other, json=payload).json()["id"] != original
    assert (
        client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]}).status_code
        == 404
    )


def test_direct_messages_and_blocks(field):
    client, (author, reader, other), _, _store = field
    sender, receiver = [client.get(ROOT + "/me", headers=user).json()["id"] for user in (author, reader)]
    path = ROOT + "/messages/" + receiver
    content = {"reference": "dm1", "body": "看到你分享的树麻雀了"}
    message = client.post(path, headers=author, json=content).json()["id"]
    assert client.post(path, headers=author, json=content).json()["id"] == message
    assert client.get(ROOT + "/messages/" + sender, headers=reader).json()["items"][0]["id"] == message
    assert not client.get(path, headers=other).json()["items"]
    assert client.get(ROOT + "/inbox", headers=reader).json()["items"][0]["peer"] == sender
    assert (
        client.post(ROOT + "/reports/" + message, headers=other, json={"reason": "test"}).status_code == 404
    )
    assert client.post(ROOT + "/reports/" + message, headers=reader, json={"reason": "test"}).is_success
    assert client.put(ROOT + "/blocks/" + sender, headers=reader).is_success
    assert client.post(path, headers=author, json={**content, "reference": "dm2"}).status_code == 403
    assert client.delete(ROOT + "/blocks/" + sender, headers=reader).is_success


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_chat_card_history_privacy_and_retries(field, kind):
    client, (author, reader, outsider), _, store = field
    sender, peer = [client.get(ROOT + "/me", headers=headers).json()["id"] for headers in (author, reader)]
    room = "group_cards"
    with store.transaction() as db:
        db.execute("INSERT INTO photos VALUES('private-img',? ,x'FFD8FFD9','{}','today')", (sender,))
        db.execute(
            "INSERT INTO publications(id,channel,status,display,owner,species,day,created) "
            "VALUES('post-a','post','approved',?,'author','','','today')",
            (json.dumps({"title": "鸟友讨论"}),),
        )
        if kind == "group":
            db.execute("INSERT INTO bird_groups VALUES(?,?,'鸟友','now','room')", (room, sender))
            db.executemany(
                "INSERT INTO group_members VALUES(?,?,'joined',?,'','')",
                [(room, member, sender) for member in (sender, peer)],
            )
    saved = client.post(
        OBS,
        headers=author,
        json={
            "reference": "my-obs",
            "date": "2026-11-29",
            "place": "私人地点",
            "note": "观察笔记",
            "point": {"latitude": 40, "longitude": 116, "system": "GCJ-02"},
            "media": "private-img",
        },
    ).json()["id"]
    group = ROOT + "/groups/" + room
    send = group + "/messages" if kind == "group" else ROOT + "/messages/" + peer
    history = group if kind == "group" else ROOT + "/messages/" + sender
    cards = [
        {"kind": "journal", "media": "private-img", "title": "我的手账"},
        {"kind": "observation", "id": saved},
        {"kind": "location", "longitude": 116.35, "latitude": 39.99},
        {"kind": "post", "id": "post-a"},
    ]
    for card in cards:
        payload = {"body": "分享", "reference": card["kind"], "card": card}
        sent = client.post(send, headers=author, json=payload)
        assert sent.status_code == 201, sent.text
        assert client.post(send, headers=author, json=payload).json() == sent.json()
    items = client.get(history, headers=reader).json()["items"]
    assert len(items) == 4
    assert items[1]["card"] == {
        "kind": "observation",
        "title": "待鉴定观察",
        "date": "2026-11-29",
        "note": "观察笔记",
        "hasPhoto": True,
    }
    assert items[2]["card"]["longitude"] == 116.35
    assert items[3]["card"]["title"] == "鸟友讨论"
    assert client.get(MAP + "/" + saved, headers=reader).status_code == 404
    photo_url = ROOT + "/chat-media/" + items[0]["id"]
    assert client.get(photo_url, headers=reader).content == bytes.fromhex("FFD8FFD9")
    assert client.get(photo_url, headers=outsider).status_code == 404
    assert (
        client.post(
            send, headers=author, json={"body": "分享", "reference": "journal", "card": cards[2]}
        ).status_code
        == 409
    )
    reverse = send if kind == "group" else history
    assert (
        client.post(
            reverse, headers=reader, json={"body": "他人的手账", "reference": "bad", "card": cards[0]}
        ).status_code
        == 404
    )
    assert (
        client.post(
            reverse, headers=reader, json={"body": "他人的观察", "reference": "bad", "card": cards[1]}
        ).status_code
        == 404
    )
    with store.transaction() as db:
        db.execute("UPDATE publications SET status='withdrawn' WHERE id='post-a'")
    assert not client.get(history, headers=reader).json()["items"][-1]["card"]["available"]
    if kind == "group":
        assert client.put(group + "/membership/leave", headers=reader).is_success
    else:
        assert client.put(ROOT + "/blocks/" + sender, headers=reader).is_success
    assert client.get(photo_url, headers=reader).status_code == 404


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_wechat_reminder_consumed_once_and_opens_correct_recipient_chat(field, kind, monkeypatch):
    from bird_business import chat_push, social

    client, (author, reader, outsider), _, store = field
    settings = client.app.state.settings
    settings.chat_template_id = "approved-template"
    settings.wechat_app_id = "wx-test"
    settings.wechat_app_secret = "test-app-secret"
    reminder_reader = {
        "Authorization": "Bearer " + client.app.state.auth.issue("wx:wx-test:intended-recipient")
    }
    sender, peer, other = [
        client.get(ROOT + "/me", headers=headers).json()["id"]
        for headers in (author, reminder_reader, outsider)
    ]
    target = sender if kind == "chat" else "group_notice"
    reminder = ROOT + "/chat-reminders/" + kind + "/" + target
    monkeypatch.setattr(social, "wechat_openid", lambda *_: "intended-recipient")
    if kind == "group":
        with store.transaction() as db:
            db.executemany(
                "INSERT INTO group_members VALUES(?,?,'joined',?,'','')",
                [(target, member, sender) for member in (sender, peer)],
            )
            db.execute("INSERT INTO group_members VALUES(?,?,'invited',?,'','')", (target, other, sender))
    assert not client.get(reminder, headers=reminder_reader).json()["armed"]
    assert client.put(reminder, headers=reader, json={"code": "mismatch"}).status_code == 404
    assert client.put(
        reminder, headers=reminder_reader, json={"code": "valid", "environment": "trial"}
    ).json()["armed"]
    route = ROOT + ("/messages/" + peer if kind == "chat" else "/groups/" + target + "/messages")
    for reference in ["first", "first", "second"]:
        assert (
            client.post(
                route, headers=author, json={"body": "private text", "reference": reference}
            ).status_code
            == 201
        )
    assert not client.get(reminder, headers=reminder_reader).json()["armed"]
    calls = []

    def gateway(path, payload):
        if "stable_token" in path:
            return {"access_token": "test-token", "expires_in": 7200}
        calls.append(payload)
        return {"errcode": 43101}

    monkeypatch.setattr(chat_push, "wechat_request", gateway)
    worker = chat_push.ChatPush(settings, store)
    assert worker.deliver_one()
    assert not worker.deliver_one()
    assert len(calls) == 1
    assert calls[0]["touser"] == "intended-recipient"
    assert calls[0]["page"] == f"field/social/index?screen={kind}&id={target}"
    assert calls[0]["miniprogram_state"] == "trial"
    assert "private text" not in str(calls[0])


def test_group_mutes_are_per_member_and_unused_wechat_credits_follow_the_recipient(field, monkeypatch):
    from bird_business import social

    client, (author, _, outsider), _, store = field
    settings = client.app.state.settings
    settings.chat_template_id = "chat-template"
    settings.wechat_app_id = "wx-test"
    settings.wechat_app_secret = "test-secret"
    monkeypatch.setattr(social, "wechat_openid", lambda _, code: code)
    readers = [
        {"Authorization": "Bearer " + client.app.state.auth.issue("wx:wx-test:" + name)}
        for name in ("first", "second")
    ]
    sender, first, second, invited = [
        client.get(ROOT + "/me", headers=headers).json()["id"] for headers in (author, *readers, outsider)
    ]
    with store.transaction() as db:
        for room in ("marsh", "lake"):
            db.execute("INSERT INTO bird_groups VALUES(?,?,?,?,?)", (room, sender, room, "", room))
            db.executemany(
                "INSERT INTO group_members VALUES(?,?,'joined',?,'','')",
                [(room, member, sender) for member in (sender, first, second)],
            )
            db.execute("INSERT INTO group_members VALUES(?,?,'invited',?,'','')", (room, invited, sender))
    marsh = ROOT + "/chat-reminders/group/marsh"
    lake = ROOT + "/chat-reminders/group/lake"
    direct = ROOT + "/chat-reminders/chat/" + sender

    def send(path, reference):
        result = client.post(ROOT + path, headers=author, json={"body": "你好", "reference": reference})
        assert result.status_code == 201
        return result.json()["id"]

    def pending():
        with store.transaction() as db:
            return {tuple(row) for row in db.execute("SELECT owner,message FROM chat_deliveries")}

    def status(path, headers):
        return client.get(path, headers=headers).json()

    assert status(marsh, readers[0])["muted"] is False
    assert client.put(marsh + "/mute", headers=outsider, json={"muted": True}).status_code == 404
    send("/groups/marsh/messages", "no-grants")
    assert not pending()
    for name, headers in zip(("first", "second"), readers, strict=True):
        for credits in (1, 2):
            assert (
                client.put(lake, headers=headers, json={"code": name, "scope": "unmuted_chats"}).json()[
                    "credits"
                ]
                == credits
            )
    shared = send("/groups/marsh/messages", "shared")
    assert send("/groups/marsh/messages", "shared") == shared
    assert pending() == {(first, shared), (second, shared)}
    assert client.put(marsh + "/mute", headers=readers[0], json={"muted": True}).is_success
    assert status(marsh, readers[0])["muted"] and not status(lake, readers[0])["muted"]
    assert not status(marsh, readers[1])["muted"] and status(direct, readers[0])["credits"] == 2
    assert pending() == {(second, shared)}
    next_message = send("/groups/marsh/messages", "muted")
    dm = send("/messages/" + first, "direct")
    entries = {(second, shared), (second, next_message), (first, dm)}
    assert pending() == entries
    assert client.put(marsh + "/mute", headers=readers[0], json={"muted": False}).is_success
    restored = send("/groups/marsh/messages", "after-unmute")
    assert pending() == entries | {(first, restored)}
    assert status(lake, readers[0])["credits"] == 0
    send("/groups/lake/messages", "no-credits-left")
    assert pending() == entries | {(first, restored)}


def test_unified_identity_daily_quiz_and_profile_badges(field, monkeypatch):
    from datetime import date, timedelta

    from bird_business import growth

    client, (owner, other, _), _, _store = field
    quiz = ROOT + "/me/quiz"
    identity = ROOT + "/account/identity"
    profile = client.put(identity, headers=owner).json()["profile"]
    number = profile["birdNumber"]
    assert number.startswith("bird") and len(number) == 12 and number[4:].isdigit()
    assert client.put(identity, headers=owner).json()["profile"]["birdNumber"] == number
    assert client.put(identity, headers=other).json()["profile"]["birdNumber"] != number
    assert client.put(
        ROOT + "/account", headers=owner, json={"nickname": "山雀", "discoverable": True}
    ).is_success
    found = client.get(ROOT + "/members", headers=other, params={"q": number}).json()["items"]
    assert [item["id"] for item in found] == [profile["id"]]
    assert (
        client.put(
            ROOT + "/account", headers=owner, json={"nickname": "山雀", "birdNumber": "1234567"}
        ).status_code
        == 422
    )
    assert client.put(ROOT + "/me/badges", headers=owner, json={"labels": ["识鸟小达人"]}).status_code == 422
    start = date(2026, 11, 30)
    for offset in range(9):
        day = start + timedelta(days=offset)
        monkeypatch.setattr(growth, "today", lambda day=day: day)
        question = client.get(quiz, headers=owner).json()
        assert "answer" not in question and question["choice"] is None
        assert client.post(quiz + "/prompt", headers=owner).json()["prompt"]
        assert not client.post(quiz + "/prompt", headers=owner).json()["prompt"]
        answer = growth.QUESTIONS[day.toordinal() % len(growth.QUESTIONS)][2]
        choice = (answer + 1) % 4 if offset == 0 else answer
        body = {"day": day.isoformat(), "choice": choice}
        result = client.put(quiz, headers=owner, json=body).json()
        assert result["choice"] == choice and result["answer"] == answer and result["explanation"]
        assert client.put(quiz, headers=owner, json={**body, "choice": (choice + 1) % 4}).json() == result
        assert client.get(quiz, headers=other).json()["choice"] is None
    assert client.put(quiz, headers=owner, json={"day": start.isoformat(), "choice": 0}).status_code == 409
    summary = client.get(ROOT + "/me", headers=owner).json()
    assert (summary["level"], summary["quizDays"], summary["quizCorrect"], summary["xp"]) == (2, 9, 8, 100)
    pinned = ["三日不辍", "每日一问"]
    assert (
        client.put(ROOT + "/me/badges", headers=owner, json={"labels": pinned}).json()["featured"] == pinned
    )
    public = client.get(ROOT + "/members/" + profile["id"], headers=other).json()["profile"]
    assert public["level"] == 2 and public["featured"] == pinned and public["birdNumber"] == number


def test_handle_registration_rename_and_competing_claims(field, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from bird_business import social

    client, (first, second, viewer), _, store = field
    account = ROOT + "/account"
    numbers = iter([1, 1, 2, 3])
    monkeypatch.setattr(social.secrets, "randbelow", lambda limit: next(numbers))
    profiles = [
        client.put(account + "/identity", headers=user).json()["profile"] for user in (first, second, viewer)
    ]
    assert [profile["birdNumber"] for profile in profiles] == ["bird00000001", "bird00000002", "bird00000003"]
    start = Barrier(2)

    def claim(user, handle):
        start.wait(timeout=5)
        return client.put(
            account, headers=user, json={"nickname": "候鸟", "birdNumber": handle, "discoverable": True}
        )

    with ThreadPoolExecutor(max_workers=2) as workers:
        replies = list(workers.map(claim, [first, second], ["BlueTit27", "bluetit27"]))
    assert sorted(reply.status_code for reply in replies) == [200, 409]
    winner = 0 if replies[0].is_success else 1
    assert replies[1 - winner].json()["error"]["code"] == "HANDLE_TAKEN"
    chosen = ["BlueTit27", "bluetit27"][winner]
    public = client.get(ROOT + "/members", headers=viewer, params={"q": "@BLUETIT27"}).json()["items"]
    assert len(public) == 1 and public[0]["id"] == profiles[winner]["id"]
    assert public[0]["birdNumber"] == public[0]["handle"] == chosen
    assert (
        client.get(ROOT + "/members/" + public[0]["id"], headers=viewer).json()["profile"]["birdNumber"]
        == chosen
    )
    user = (first, second)[winner]
    for invalid in ("", "27Tit", "OnlyLetters", "Tit_27", "鸟友27", "a1", "a" * 24 + "1"):
        result = client.put(account, headers=user, json={"nickname": "新昵称", "birdNumber": invalid})
        assert result.status_code == 422 and result.json()["error"]["code"] == "INVALID_HANDLE"
    assert client.put(account, headers=user, json={"nickname": "新昵称"}).is_success
    assert client.put(account + "/identity", headers=user).json()["birdNumber"] == chosen
    with store.transaction() as db:
        db.execute("UPDATE profiles SET handle='old_003' WHERE member=?", (profiles[2]["id"],))
    assert client.put(account, headers=viewer, json={"nickname": "老鸟友", "handle": "old_003"}).is_success
    assert client.get(account, headers=viewer).json()["birdNumber"] == "old_003"
    assert client.put(account, headers=viewer, json={"nickname": "老鸟友", "birdNumber": "Marsh3"}).is_success


def test_external_rights_and_withdrawal(field):
    client, _, _, store = field
    record = {
        "datasetKey": DATASET,
        "key": 123,
        "species": "Passer montanus",
        "occurrenceStatus": "DETECTED",
        "license": "https://creativecommons.org/publicdomain/zero/1.0/",
        "coordinateUncertaintyInMeters": 30,
        "eventDate": "2026-11-01",
        "decimalLatitude": 39.91471,
        "decimalLongitude": 116.39937,
    }
    assert (
        snapshot(
            store,
            [
                record,
                {**record, "key": 124, "informationWithheld": "sensitive"},
                {**record, "key": 125, "license": "all rights reserved"},
            ],
        )
        == 1
    )
    item = client.get(ROOT + "/external").json()["items"][0]
    assert item["id"] == "gbif_123" and item["precisionLabel"] == "约一公里公开网格"
    assert snapshot(store, []) == 0 and not client.get(ROOT + "/external").json()["items"]


def test_external_clusters_split_without_losing_records_or_exposing_private_points(field):
    client, (owner, _, _), _, store = field
    record = dict(
        datasetKey="6ff8b3b0-ef0f-4f79-a310-5a5615c6aa0b",
        occurrenceStatus="DETECTED",
        species="Passer montanus",
        eventDate="2026-11-01",
        decimalLatitude=39.9,
        decimalLongitude=116.4,
        license="http://creativecommons.org/licenses/by/4.0/legalcode",
        coordinateUncertaintyInMeters=15,
        recordedBy="Contributor",
    )
    rows = [{**record, "key": key, "decimalLongitude": 116.4 if key < 305 else 116.44} for key in range(310)]
    assert snapshot(store, rows) == 310
    bounds = dict(
        minLatitude=39.7, maxLatitude=40.2, minLongitude=116.1, maxLongitude=116.8, origin="external"
    )

    def clusters(zoom, **filters):
        return client.get(MAP, params={**bounds, "zoom": zoom, **filters}, headers=owner).json()

    broad, fine = clusters(4), clusters(12)
    assert broad["total"] == fine["total"] == 310 and len(broad["clusters"]) == 1
    assert sorted(group["count"] for group in fine["clusters"]) == [5, 305]
    assert clusters(12, scope="mine")["total"] == 0
    page = client.get(ROOT + "/external", params={"limit": 1}).json()
    assert page["hasMore"] and page["items"][0]["source"] == "Birda · GBIF"
    assert page["items"][0]["attribution"] == "Contributor"


def test_incomplete_external_snapshot_is_rejected(monkeypatch):
    from bird_business import import_community

    pages = iter(
        [
            dict(offset=0, count=2, results=[{"key": 1}], endOfRecords=False),
            dict(offset=1, count=2, results=[{"key": 1}], endOfRecords=True),
        ]
    )
    monkeypatch.setattr(import_community, "fetch_page", lambda *_: next(pages))
    with pytest.raises(ValueError, match="incomplete"):
        import_community.collect_rows(DATASET)


def publish_forum(field, owner=None, *, species=None, approved=True, **options):
    client, users, staff, _ = field
    owner = owner or users[0]
    payload = {"title": "一次观察", "body": "树下看到了一只鸟。", "channels": ["post"], **options}
    if species:
        payload["species"] = species
    preview = client.post(ROOT + "/previews", headers=owner, json=payload)
    assert preview.status_code == 200, preview.text
    response = client.post(ROOT + "/publications", headers=owner, json={"preview": preview.json()["id"]})
    assert response.status_code == 201, response.text
    post = response.json()["items"][0]["id"]
    if approved:
        assert client.post(
            ROOT + "/moderation/" + post, headers=staff, json={"status": "approved"}
        ).is_success
    return post


def test_live_species_search_is_stable_paginated_and_treats_wildcards_as_text(field):
    client, _, _, _ = field
    endpoint = "/api/v1/species"
    pages = [client.get(endpoint, params={"q": "鹤", "limit": 2, "offset": n}).json() for n in (0, 2)]
    assert pages[0]["hasMore"] and pages[0]["offset"] == 0
    ids = [row["id"] for page in pages for row in page["items"]]
    assert len(ids) == len(set(ids)) == 4
    assert client.get(endpoint, params={"q": "鹤", "limit": 4}).json()["items"] == sum(
        [p["items"] for p in pages], []
    )
    exact = client.get(endpoint, params={"q": "喜鹊"}).json()["items"]
    assert exact[0]["name"] == "喜鹊"
    for keyword in ("%", "_", "\\"):
        assert client.get(endpoint, params={"q": keyword}).json()["total"] == 0
    assert client.get(endpoint, params={"q": "  喜鹊  "}).json()["items"] == exact
    assert client.get(endpoint, params={"offset": -1}).status_code == 422


def test_feed_interactions_are_per_viewer_and_only_approved_replies_are_counted(field):
    client, (author, reader, other), staff, _ = field
    post = publish_forum(field)
    hidden = publish_forum(field, approved=False)
    path = ROOT + "/publications/" + post
    for user in (author, reader):
        assert client.put(path + "/like", headers=user).json()["active"]
        assert client.put(path + "/like", headers=user).json()["likes"] == (1 if user == author else 2)
    assert client.put(path + "/bookmark", headers=reader).json()["bookmarked"]
    pending = client.post(
        path + "/replies", headers=reader, json={"body": "待审核回复", "reference": "pending"}
    ).json()["id"]
    approved = client.post(
        path + "/replies", headers=author, json={"body": "公开回复", "reference": "approved"}
    ).json()["id"]
    client.post(ROOT + "/moderation/" + approved, headers=staff, json={"status": "approved"})
    for viewer in (None, author, reader, other):
        listing = client.get(ROOT + "/posts", headers=viewer or {}).json()
        assert listing["total"] == 1 and not listing["hasMore"]
        row = listing["items"][0]
        assert row["id"] == post and row["id"] != hidden
        assert (row["likes"], row["replyCount"]) == (2, 1)
        assert row["bookmarked"] == (viewer == reader)
        assert ("like" in row["reactions"]) == (viewer in (author, reader))
        assert "bookmarks" not in row
        replies = client.get(path, headers=viewer or {}).json()["replies"]
        assert (pending in {r["id"] for r in replies}) == (viewer == reader)
    assert client.delete(path + "/reactions/like", headers=reader).json()["likes"] == 1
    assert client.delete(path + "/reactions/bookmark", headers=reader).json()["bookmarked"] is False


def test_nested_replies_validate_parent_visibility_and_retain_idempotency(field):
    client, (author, reader, other), staff, _ = field
    first = publish_forum(field)
    second = publish_forum(field)
    path = ROOT + "/publications/" + first + "/replies"

    def send(who, body, code=201):
        response = client.post(path, headers=who, json=body)
        assert response.status_code == code, response.text
        return response.json()

    root = send(author, {"body": "第一层", "reference": "root"})["id"]
    child_body = {"body": "第二层", "reference": "child", "parentId": root}
    send(reader, child_body, 404)
    client.post(ROOT + "/moderation/" + root, headers=staff, json={"status": "approved"})
    child = send(reader, child_body)["id"]
    assert send(reader, child_body)["id"] == child
    send(reader, {**child_body, "body": "复用键修改内容"}, 409)
    send(reader, {**child_body, "parentId": None}, 409)
    client.post(ROOT + "/moderation/" + child, headers=staff, json={"status": "approved"})
    grandchild = send(other, {"body": "第三层", "reference": "grandchild", "parentId": child})["id"]
    client.post(ROOT + "/moderation/" + grandchild, headers=staff, json={"status": "approved"})
    crossed = client.post(
        ROOT + "/publications/" + second + "/replies",
        headers=reader,
        json={"body": "不能跨帖引用", "reference": "crossed", "parentId": root},
    )
    assert crossed.status_code == 404
    replies = client.get(path.removesuffix("/replies"), headers=author).json()["replies"]
    indexed = {row["id"]: row for row in replies}
    assert indexed[root]["parentId"] is None
    assert indexed[child]["parentId"] == root and indexed[grandchild]["parentId"] == child
    assert indexed[child]["replyToName"] and indexed[grandchild]["publicName"]
    client.post(ROOT + "/moderation/" + root, headers=staff, json={"status": "rejected"})
    replies = client.get(path.removesuffix("/replies")).json()["replies"]
    assert root not in {row["id"] for row in replies}
    assert next(row for row in replies if row["id"] == child)["replyToName"] == ""
    send(other, {"body": "不可回复已隐藏楼层", "reference": "hidden", "parentId": root}, 404)


def test_species_discussion_topic_is_explicit_and_cannot_override_observations_or_sources(field):
    client, (author, _, _), _, _ = field
    species = client.get("/api/v1/species", params={"q": "树麻雀"}).json()["items"][0]["id"]
    post = publish_forum(field, species=species)
    assert client.get(ROOT + "/posts", params={"species": species}).json()["items"][0]["id"] == post
    assert client.get("/api/v1/species/" + species).json()["features"]["speciesPosts"]
    for overrides in ({"channels": ["map"]}, {"external": "gbif_1"}, {"sighting": "obs_unknown"}):
        response = client.post(
            ROOT + "/previews",
            headers=author,
            json={"body": "话题", "channels": ["post"], "species": species, **overrides},
        )
        assert response.status_code == 422
    assert (
        client.post(
            ROOT + "/previews",
            headers=author,
            json={"body": "无效鸟种", "channels": ["post"], "species": "missing"},
        ).status_code
        == 404
    )


def test_guide_discussions_share_approved_posts_and_follow_poll_adoption(field):
    client, (author, reader, _), _, store = field
    first, second, adopted = list(store.guide_orders)[:3]

    def feed(species="", **params):
        return client.get(ROOT + "/posts", params={"species": species, **params}).json()

    def ids(species):
        return {post["id"] for post in feed(species)["items"]}

    ordinary = publish_forum(field, species=first, species_tags=[first, second, second])
    poll = publish_forum(field, identification_help=True, species_tags=[first, second])
    untagged = publish_forum(field, identification_help=True)
    publish_forum(field, approved=False, species_tags=[first])
    assert ids(first) == ids(second) == {ordinary, poll}
    assert ids("") == {ordinary, poll, untagged}
    page = feed(second, limit=1)
    assert page["hasMore"] and page["total"] == 2
    assert page["items"][0]["id"] != feed(second, limit=1, offset=1)["items"][0]["id"]
    for record in (poll, untagged):
        path = ROOT + "/publications/" + record
        choice = {"species": adopted}
        assert client.put(path + "/identification/vote", headers=reader, json=choice).is_success
        assert record not in ids(adopted)
        assert client.put(path + "/identification/resolve", headers=author, json=choice).is_success
        detail = client.get(path).json()
        assert [tag["id"] for tag in detail["speciesTags"]] == [adopted]
        assert detail["poll"]["result"]["id"] == adopted
    assert ids(first) == ids(second) == {ordinary}
    assert ids(adopted) == {poll, untagged}
    assert {item["id"] for item in feed()["items"]} == {ordinary, poll, untagged}
    library = client.get("/api/v1/species/library/recorded").json()["items"]
    assert {item["id"] for item in library} == {first, adopted}
    tags = feed(second)["items"][0]["speciesTags"]
    assert len(tags) == 2 and {tag["id"] for tag in tags} == {first, second}
    assert client.delete(ROOT + "/publications/" + ordinary, headers=author).is_success
    assert not ids(second)


def test_species_tags_validate_catalogue_and_channels(field):
    client, (author, _, _), _, store = field
    species = next(iter(store.guide_orders))
    payload = {"body": "鸟种讨论", "species_tags": [species], "channels": ["post"]}
    for overrides, status in [
        ({"channels": ["map"]}, 422),
        ({"species_tags": ["missing"]}, 404),
        ({"species_tags": [species] * 6}, 422),
    ]:
        response = client.post(ROOT + "/previews", headers=author, json={**payload, **overrides})
        assert response.status_code == status


def test_reply_parent_migration_preserves_the_old_database_and_reopens_idempotently(tmp_path):
    import sqlite3
    from contextlib import closing

    from bird_business.community_store import CommunityStore

    database = tmp_path / "old.sqlite"
    with closing(sqlite3.connect(database)) as db, db:
        db.execute(
            "CREATE TABLE replies(id TEXT PRIMARY KEY,post TEXT NOT NULL,owner TEXT NOT NULL,body TEXT,"
            "species TEXT,status TEXT NOT NULL,created TEXT NOT NULL,ref TEXT NOT NULL,UNIQUE(owner,ref))"
        )
        db.execute(
            "INSERT INTO replies VALUES(?,?,?,?,?,?,?,?)",
            ("old", "post", "owner", "原回复", None, "approved", "2026-11-01", "retry"),
        )
    catalog = BusinessSettings().catalog_path
    for _ in range(2):
        store = CommunityStore(database, catalog)
        with store.transaction() as db:
            row = dict(db.execute("SELECT * FROM replies WHERE id='old'").fetchone())
            assert row["body"] == "原回复" and row["status"] == "approved" and row["parent"] is None
            assert len(list(db.execute("PRAGMA table_info(replies)"))) == 9
        store.db.close()


def test_reply_pagination_is_bounded_without_leaking_another_readers_pending_reply(field):
    client, (author, reader, other), _, store = field
    post = publish_forum(field)
    owner = client.get(ROOT + "/me", headers=author).json()["id"]
    with store.transaction() as db:
        db.executemany(
            "INSERT INTO replies(id,post,owner,body,status,created,ref,parent) VALUES(?,?,?,?,?,?,?,?)",
            [
                (f"page_{i:03}", post, owner, "公开回复", "approved", "2026-11-25", f"page_{i}", None)
                for i in range(102)
            ],
        )
    pending = client.post(
        ROOT + "/publications/" + post + "/replies",
        headers=reader,
        json={"body": "仅作者可见", "reference": "private-pending"},
    ).json()["id"]
    path = ROOT + "/publications/" + post
    for user, expected in ((reader, 103), (other, 102)):
        first = client.get(path, headers=user).json()
        second = client.get(path, headers=user, params={"replyOffset": 100}).json()
        assert first["replyHasMore"] and not second["replyHasMore"]
        rows = first["replies"] + second["replies"]
        assert len({row["id"] for row in rows}) == expected
        assert (pending in {row["id"] for row in rows}) == (user == reader)
        assert first["replyCount"] == second["replyCount"] == 102
    assert client.get(path, params={"replyOffset": -1}).status_code == 422


def test_species_places_sort_globally_before_pagination_and_use_date_within_distance(field):
    import json

    client, _, _, database = field
    species = "avibase-C22FBF8D"
    with database.transaction() as db:
        for index, (lat, day) in enumerate(
            [(40.2, "2026-11-24"), (40.0, "2026-10-01"), (40.1, "2026-11-23")]
        ):
            db.execute(
                "INSERT INTO publications(id,owner,channel,status,display,species,lat,lon,day,created) "
                "VALUES(?, 'gbif','map','approved',?,?,?,116.3,?,?)",
                (
                    f"sort-{index}",
                    json.dumps({"placeName": "Beijing"}),
                    species,
                    lat,
                    day,
                    f"2026-11-25T00:00:0{index}Z",
                ),
            )
    route = f"/api/v1/species/{species}/places"
    point = {"latitude": 40, "longitude": 116.3}
    near = [
        client.get(route, params={**point, "sort": "distance", "limit": 1, "offset": offset}).json()["items"][
            0
        ]
        for offset in range(3)
    ]
    assert [row["displayLocation"]["latitude"] for row in near] == [40.0, 40.1, 40.2]
    assert near[0]["km"] == 0
    recent = client.get(route, params={**point, "sort": "recent"}).json()
    assert [row["latest"] for row in recent["items"]] == ["2026-11-24", "2026-11-23", "2026-10-01"]
    assert recent["sort"] == "recent" and recent["recordCount"] == 3
    assert client.get(route, params={"sort": "distance"}).status_code == 422
    assert client.get(route, params={"latitude": 40}).status_code == 422


def test_observation_date_cursor_is_stable_and_cannot_be_used_for_collection_order(field):
    import json

    client, (owner, _, _), _, database = field
    species = "avibase-C22FBF8D"
    with database.transaction() as db:
        for index, day in enumerate(["2026-11-01", "2026-10-01", "2026-11-01", ""]):
            db.execute(
                "INSERT INTO publications(id,owner,channel,status,display,species,lat,lon,day,created) "
                "VALUES(?, 'gbif','map','approved',?,?,40,116.3,?,?)",
                (
                    f"date-{index}",
                    json.dumps({"placeName": "Beijing", "speciesName": "麻雀"}),
                    species,
                    day,
                    f"2026-11-25T00:00:0{index}Z",
                ),
            )
    items, cursor = [], ""
    for _ in range(4):
        result = client.get(
            MAP, headers=owner, params={"sort": "recent", "limit": 1, "cursor": cursor}
        ).json()
        items.extend(result["items"])
        cursor = result["nextCursor"]
        assert result["sort"] == "recent"
    assert [row["id"] for row in items] == ["date-2", "date-0", "date-1", "date-3"]
    assert not cursor
    first = client.get(MAP, headers=owner, params={"sort": "recent", "limit": 1}).json()
    assert client.get(MAP, headers=owner, params={"cursor": first["nextCursor"]}).status_code == 422


def test_map_clusters_distinguish_the_owners_private_records_without_exposing_them_to_others(field):
    client, (author, reader, _), _staff, store = field
    row = dict(
        key=76001,
        datasetKey="6ff8b3b0-ef0f-4f79-a310-5a5615c6aa0b",
        occurrenceStatus="DETECTED",
        species="Passer montanus",
        eventDate="2026-11-01",
        decimalLatitude=39.9,
        decimalLongitude=116.4,
        license="http://creativecommons.org/licenses/by/4.0/legalcode",
        coordinateUncertaintyInMeters=15,
        recordedBy="Contributor",
    )
    assert snapshot(store, [row]) == 1
    species = client.get("/api/v1/species", params={"q": "树麻雀"}).json()["items"][0]["id"]
    photo = BytesIO()
    Image.new("RGB", (40, 30), "green").save(photo, "JPEG")
    media = client.post(
        ROOT + "/media", headers=author, files={"file": ("bird.jpg", photo.getvalue())}
    ).json()["id"]
    response = client.post(
        OBS,
        headers=author,
        json={
            "reference": "private-cluster",
            "analysis": "analysis-private",
            "target": 1,
            "species": species,
            "date": "2026-11-28",
            "time": "07:30",
            "point": {"latitude": 39.9, "longitude": 116.4, "system": "GCJ-02"},
            "place": "private location",
            "media": media,
        },
    )
    assert response.status_code == 201
    own = client.get(MAP, params={"zoom": 3}, headers=author).json()
    other = client.get(MAP, params={"zoom": 3}, headers=reader).json()
    assert own["total"] == 2
    assert sorted((group["visibility"], group["count"]) for group in own["clusters"]) == [
        ("private", 1),
        ("public", 1),
    ]
    assert other["total"] == 1
    assert all(group["visibility"] == "public" for group in other["clusters"])
    public = {"scope": "public"}
    guest = client.get(MAP, params={**public, "zoom": 3}).json()
    assert guest == other
    page = client.get(MAP, params={**public, "sort": "recent"}).json()
    assert len(page["items"]) == 1 and page["items"][0]["visibility"] == "public"
    assert "private location" not in json.dumps(page)
    assert client.get(MAP, params={"scope": "mine"}).status_code == 401
    assert client.get(MAP).status_code == 401
    assert client.get(MAP + "/" + response.json()["id"]).status_code == 401
    assert client.get(MAP, headers={"Authorization": "Bearer invalid"}, params=public).status_code == 401
    with store.transaction() as db:
        db.execute("UPDATE taxa SET sensitive=1 WHERE id=?", (species,))
    assert client.get(MAP, params=public).json()["items"] == []
    assert client.get(MAP, params={**public, "zoom": 3}).json()["total"] == 0


def test_selected_public_location_keeps_the_chosen_point_and_legacy_previews_stay_approximate(field):
    client, (author, reader, _), staff, _store = field
    species = client.get("/api/v1/species", params={"q": "树麻雀"}).json()["items"][0]["id"]
    point = {"latitude": 39.997513, "longitude": 116.329087, "system": "GCJ-02"}
    record = client.post(
        OBS,
        headers=author,
        json={
            "reference": "selected-location",
            "species": species,
            "point": point,
            "place": "所选观鸟地点",
            "date": "2026-11-29",
        },
    ).json()["id"]
    assert client.get(ROOT + "/capabilities").json()["mapSelectedLocation"] == 1
    selected = client.post(
        ROOT + "/previews",
        headers=author,
        json={
            "sighting": record,
            "channels": ["map", "post"],
            "location_precision": "selected",
            "share_date": True,
        },
    ).json()
    display = selected["display"]["map"]
    expected = {"latitude": point["latitude"], "longitude": point["longitude"]}
    assert display["displayLocation"] == expected
    assert display["locationPrecision"] == "selected"
    assert display["precisionLabel"] == "作者所选位置"
    assert selected["display"]["post"]["displayLocation"] is None
    publications = client.post(
        ROOT + "/publications",
        headers=author,
        json={
            "preview": selected["id"],
        },
    ).json()["items"]
    for publication in publications:
        assert client.post(
            ROOT + "/moderation/" + publication["id"], headers=staff, json={"status": "approved"}
        ).is_success
    pin = next(item["id"] for item in publications if item["channel"] == "map")
    assert client.get(MAP + "/" + pin, headers=reader).json()["displayLocation"] == expected
    places = client.get("/api/v1/species/" + species + "/places").json()
    assert places["items"][0]["displayLocation"] == expected
    old = client.post(
        ROOT + "/previews",
        headers=author,
        json={
            "sighting": record,
            "channels": ["map"],
        },
    ).json()["display"]["map"]
    assert old["displayLocation"] == {"latitude": 40.0, "longitude": 116.3}
    assert old["placeName"] == "约十公里范围"
    assert "locationPrecision" not in old


def approved_reply(field, post, author, reference, parent=None):
    client, _, staff, _ = field
    response = client.post(
        ROOT + "/publications/" + post + "/replies",
        headers=author,
        json={"body": "保留真实回复", "reference": reference, "parentId": parent},
    )
    assert response.status_code == 201
    reply_id = response.json()["id"]
    assert client.post(
        ROOT + "/moderation/" + reply_id, headers=staff, json={"status": "approved"}
    ).is_success
    return reply_id


def test_reply_likes_are_idempotent_scoped_and_never_expose_pending_replies(field):
    client, (author, reader, other), _, _ = field
    post = publish_forum(field)
    reply_id = approved_reply(field, post, reader, "reply-like")
    child = approved_reply(field, post, other, "reply-child-like", reply_id)
    path = ROOT + "/publications/" + post
    endpoint = path + "/replies/" + child + "/like"
    assert client.put(endpoint).status_code == 401
    for _ in range(2):
        assert client.put(endpoint, headers=author).json() == {"id": child, "liked": True, "likes": 1}
    assert client.put(endpoint, headers=reader).json()["likes"] == 2
    for headers, liked in (({}, False), (author, True), (other, False)):
        detail = client.get(path, headers=headers).json()
        row = next(r for r in detail["replies"] if r["id"] == child)
        assert row["likes"] == 2 and row["liked"] is liked
        assert detail["features"]["replyLikes"]
    for _ in range(2):
        assert client.delete(endpoint, headers=author).json()["likes"] == 1
    wrong = publish_forum(field)
    assert (
        client.put(
            ROOT + "/publications/" + wrong + "/replies/" + child + "/like", headers=author
        ).status_code
        == 404
    )
    pending = client.post(
        path + "/replies", headers=reader, json={"body": "尚未审核", "reference": "like-pending"}
    ).json()["id"]
    assert client.put(path + "/replies/" + pending + "/like", headers=reader).status_code == 404
    assert client.delete(path, headers=author).is_success
    assert client.put(endpoint, headers=reader).status_code == 404


def test_only_the_post_author_can_pin_approved_replies_and_a_late_unpin_cannot_clear_a_new_pin(field):
    client, (author, reader, other), staff, store = field
    post = publish_forum(field)
    first = approved_reply(field, post, reader, "pin-first")
    second = approved_reply(field, post, other, "pin-second", first)
    path = ROOT + "/publications/" + post

    def pin(reply_id):
        return path + "/replies/" + reply_id + "/pin"

    assert client.put(pin(first), headers=reader).status_code == 403
    for _ in range(2):
        assert client.put(pin(first), headers=author).json()["pinnedReply"]["id"] == first
    assert client.put(pin(second), headers=author).json()["pinnedReply"]["id"] == second
    assert client.delete(pin(first), headers=author).json()["pinnedReply"]["id"] == second
    # The pin is available even when it lies outside the current replies page.
    detail = client.get(path, params={"replyOffset": 100}, headers=author).json()
    assert detail["replies"] == [] and detail["pinnedReply"]["id"] == second and detail["canPinReplies"]
    public = client.get(path).json()
    assert not public["canPinReplies"] and public["pinnedReply"]["parentId"] == first
    with store.transaction() as db:
        db.execute("UPDATE replies SET status='rejected' WHERE id=?", (second,))
    assert client.get(path).json()["pinnedReply"] is None
    assert client.put(pin(second), headers=author).status_code == 404
    other_post = publish_forum(field)
    assert (
        client.put(
            ROOT + "/publications/" + other_post + "/replies/" + first + "/pin", headers=author
        ).status_code
        == 404
    )
    assert client.put(pin(first), headers=author).is_success
    assert client.delete(pin(first), headers=author).json()["pinnedReply"] is None


def test_checkins_are_idempotent_server_dated_private_and_do_not_award_points(field, monkeypatch):
    from datetime import date

    from bird_business import checkins

    client, (author, reader, _), _, store = field
    endpoint = ROOT + "/checkins"
    monkeypatch.setattr(checkins, "today", lambda: date(2026, 11, 28))
    assert client.get(endpoint).status_code == 401
    client.app.state.settings.allow_anonymous = True
    assert client.get(endpoint).status_code == 401
    assert client.post(endpoint, json={"version": 1}).status_code == 401
    client.app.state.settings.allow_anonymous = False
    assert client.post(endpoint, headers=author, json={"version": 1, "day": "2026-01-01"}).status_code == 422
    for day in [28, 29, 30]:
        monkeypatch.setattr(checkins, "today", lambda day=day: date(2026, 11, day))
        assert client.post(endpoint, headers=author, json={"version": 1}).status_code == 201
        again = client.post(endpoint, headers=author, json={"version": 1})
        assert again.status_code == 200 and again.json()["streak"] == day - 27
    summary = client.get(endpoint, headers=author)
    assert summary.headers["cache-control"] == "no-store"
    assert summary.json()["total"] == 3 and summary.json()["checkedIn"]
    other = client.get(endpoint, headers=reader).json()
    assert not other["checkedIn"] and other["total"] == 0 and not other["days"]
    monkeypatch.setattr(checkins, "today", lambda: date(2026, 12, 1))
    still_current = client.get(endpoint, headers=author).json()
    assert still_current["streak"] == 3 and not still_current["checkedIn"]
    monkeypatch.setattr(checkins, "today", lambda: date(2026, 12, 2))
    assert client.get(endpoint, headers=author).json()["streak"] == 0
    restarted = client.post(endpoint, headers=author, json={"version": 1}).json()
    assert restarted["streak"] == 1 and restarted["best"] == 3 and restarted["total"] == 4
    with store.transaction() as db:
        assert db.execute("SELECT count(*) FROM member_checkins").fetchone()[0] == 4
        assert db.execute("SELECT count(*) FROM publications").fetchone()[0] == 0


def test_group_previews_hide_blocked_senders_and_never_expose_prejoin_history(field):
    client, users, _, _ = field
    ids = [
        client.put(
            ROOT + "/account", headers=user, json={"nickname": "鸟友", "handle": f"preview{i}"}
        ).json()["id"]
        for i, user in enumerate(users)
    ]
    room = client.post(
        ROOT + "/groups", headers=users[0], json={"name": "晨光", "reference": "preview-room"}
    ).json()["id"]
    route = ROOT + "/groups/" + room
    client.put(ROOT + "/friends/" + ids[1] + "/request", headers=users[0])
    client.put(ROOT + "/friends/" + ids[0] + "/accept", headers=users[1])
    client.post(
        route + "/messages", headers=users[0], json={"body": "入群前的私密文字", "reference": "before"}
    )
    client.put(route + "/invites/" + ids[1], headers=users[0])
    invitation = client.get(ROOT + "/groups", headers=users[1]).json()["items"][0]
    assert "lastMessage" not in invitation
    assert client.put(route + "/membership/accept", headers=users[1]).is_success
    assert client.get(ROOT + "/groups", headers=users[1]).json()["items"][0]["lastMessage"] is None
    client.post(route + "/messages", headers=users[0], json={"body": "现在可以看见", "reference": "after"})
    assert (
        client.get(ROOT + "/groups", headers=users[1]).json()["items"][0]["lastMessage"]["body"]
        == "现在可以看见"
    )
    assert client.put(ROOT + "/blocks/" + ids[0], headers=users[1]).is_success
    blocked = client.get(ROOT + "/groups", headers=users[1]).json()["items"][0]
    assert blocked["lastMessage"] is None and blocked["unread"] == 0
    assert not client.get(ROOT + "/groups", headers=users[2]).json()["items"]


def test_group_avatar_is_owner_managed_square_scoped_and_emits_one_notice_per_change(field):
    client, users, _, store = field
    ids = [
        client.put(ROOT + "/account", headers=user, json={"nickname": "鸟友", "handle": f"avatar{i}"}).json()[
            "id"
        ]
        for i, user in enumerate(users)
    ]
    room = client.post(
        ROOT + "/groups", headers=users[0], json={"name": "晨光", "reference": "avatar-room"}
    ).json()["id"]
    route = ROOT + "/groups/" + room
    client.put(ROOT + "/friends/" + ids[1] + "/request", headers=users[0])
    client.put(ROOT + "/friends/" + ids[0] + "/accept", headers=users[1])
    client.put(route + "/invites/" + ids[1], headers=users[0])

    def upload(user, color, size=(640, 640)):
        output = BytesIO()
        Image.new("RGB", size, color).save(output, "PNG")
        return client.post(
            ROOT + "/media", headers=user, files={"file": ("avatar.png", output.getvalue(), "image/png")}
        ).json()["id"]

    first = upload(users[0], "green")
    wrong_owner = upload(users[1], "blue")
    nonsquare = upload(users[0], "white", (640, 480))
    assert client.put(route + "/avatar", headers=users[0], json={"media": nonsquare}).status_code == 422
    assert client.put(route + "/avatar", headers=users[0], json={"media": wrong_owner}).status_code == 404
    result = client.put(route + "/avatar", headers=users[0], json={"media": first})
    assert result.is_success
    version = result.json()["avatarVersion"]
    assert (
        client.put(route + "/avatar", headers=users[0], json={"media": first}).json()["avatarVersion"]
        == version
    )
    assert client.get(route, headers=users[0]).json()["canEditAvatar"]
    invite = client.get(ROOT + "/groups", headers=users[1]).json()["items"][0]
    assert invite["avatarVersion"] == version and "lastMessage" not in invite
    photo = client.get(route + "/avatar/" + version, headers=users[1])
    assert photo.is_success and photo.headers["cache-control"] == "private, no-store"
    with Image.open(BytesIO(photo.content)) as decoded:
        assert decoded.size == (512, 512) and not decoded.getexif()
    assert client.get(route + "/avatar/" + version, headers=users[2]).status_code == 404
    assert client.get(route + "/avatar/" + "a" * 64, headers=users[0]).status_code == 404
    client.put(route + "/membership/accept", headers=users[1])
    assert not client.get(route, headers=users[1]).json()["canEditAvatar"]
    assert client.put(route + "/avatar", headers=users[1], json={"media": wrong_owner}).status_code == 404
    second = upload(users[0], "yellow")
    assert (
        client.put(
            route + "/avatar", headers=users[0], json={"media": second, "expectedVersion": ""}
        ).status_code
        == 409
    )
    updated = client.put(
        route + "/avatar", headers=users[0], json={"media": second, "expectedVersion": version}
    ).json()["avatarVersion"]
    assert updated != version
    assert client.get(route + "/avatar/" + version, headers=users[0]).status_code == 404
    assert client.put(route + "/membership/leave", headers=users[1]).is_success
    assert client.get(route + "/avatar/" + updated, headers=users[1]).status_code == 404
    with store.transaction() as db:
        assert db.execute("SELECT count(*) FROM group_messages").fetchone()[0] == 2
        assert db.execute("SELECT count(*) FROM group_events WHERE kind='avatar'").fetchone()[0] == 2
    assert client.put(route + "/membership/disband", headers=users[0]).is_success
    with store.transaction() as db:
        assert db.execute("SELECT count(*) FROM group_avatars").fetchone()[0] == 0


def test_reply_photos_preserve_ownership_moderation_thread_and_idempotency(field):
    client, (author, reader, _), staff, _store = field
    post, other = publish_forum(field), publish_forum(field)
    route = ROOT + "/publications/" + post

    def upload(who, color):
        output = BytesIO()
        Image.new("RGB", (40, 30), color).save(output, "PNG")
        response = client.post(ROOT + "/media", headers=who, files={"file": ("photo.png", output.getvalue())})
        assert response.status_code == 201
        return response.json()["id"]

    owned, foreign = upload(reader, "green"), upload(author, "blue")
    root = client.post(
        route + "/replies", headers=author, json={"body": "Root", "reference": "photo-root"}
    ).json()["id"]
    client.post(ROOT + "/moderation/" + root, headers=staff, json={"status": "approved"})
    payload = {"body": "", "media": [owned], "reference": "photo-reply", "parentId": root}
    assert (
        client.post(route + "/replies", headers=reader, json={**payload, "media": [foreign]}).status_code
        == 404
    )
    assert (
        client.post(route + "/replies", headers=reader, json={**payload, "media": [owned] * 4}).status_code
        == 422
    )
    assert client.post(route + "/replies", headers=reader, json={**payload, "media": []}).status_code == 422
    response = client.post(route + "/replies", headers=reader, json=payload)
    assert response.status_code == 201, response.text
    reply_id = response.json()["id"]
    assert client.post(route + "/replies", headers=reader, json=payload).json()["id"] == reply_id
    assert (
        client.post(route + "/replies", headers=reader, json={**payload, "media": [foreign]}).status_code
        == 409
    )
    photo_route = route + "/replies/" + reply_id + "/photos/0"
    assert client.get(photo_route).status_code == 404
    private = client.get(route, headers=reader).json()
    pending = next(row for row in private["replies"] if row["id"] == reply_id)
    assert pending["mediaCount"] == 1 and pending["gallery"] == []
    client.post(ROOT + "/moderation/" + reply_id, headers=staff, json={"status": "approved"})
    public = client.get(route).json()
    reply = next(row for row in public["replies"] if row["id"] == reply_id)
    assert reply["gallery"] == [{"image": photo_route}] and reply["parentId"] == root
    assert client.get(photo_route).headers["content-type"] == "image/jpeg"
    assert (
        client.get(ROOT + "/publications/" + other + "/replies/" + reply_id + "/photos/0").status_code == 404
    )
    client.post(ROOT + "/moderation/" + reply_id, headers=staff, json={"status": "rejected"})
    assert client.get(photo_route).status_code == 404


def test_group_rename_creates_server_authored_notice_once_and_cannot_be_spoofed(field):
    client, users, _staff, _store = field
    ids = [
        client.put(ROOT + "/account", headers=user, json={"nickname": "鸟友", "handle": f"notice{i}"}).json()[
            "id"
        ]
        for i, user in enumerate(users)
    ]
    room = client.post(
        ROOT + "/groups", headers=users[0], json={"name": "Before", "reference": "notice-group"}
    ).json()["id"]
    route = ROOT + "/groups/" + room
    client.put(ROOT + "/friends/" + ids[1] + "/request", headers=users[0])
    client.put(ROOT + "/friends/" + ids[0] + "/accept", headers=users[1])
    client.put(route + "/invites/" + ids[1], headers=users[0])
    client.put(route + "/membership/accept", headers=users[1])
    body = {"name": "After", "expectedName": "Before"}
    assert client.put(route + "/name", headers=users[1], json=body).status_code == 404
    assert client.put(route + "/name", headers=users[2], json=body).status_code == 404
    changed = client.put(route + "/name", headers=users[0], json=body)
    assert changed.is_success, changed.text
    assert client.put(route + "/name", headers=users[0], json=body).is_success
    assert (
        client.put(
            route + "/name", headers=users[0], json={"name": "Stale", "expectedName": "Before"}
        ).status_code
        == 409
    )
    for user in users[:2]:
        history = client.get(route, headers=user).json()
        assert history["name"] == "After" and len(history["items"]) == 1
        assert history["items"][0]["system"] == "name" and "After" in history["items"][0]["body"]
    assert (
        client.post(
            route + "/messages",
            headers=users[0],
            json={"body": "Spoof", "reference": "spoof", "system": "avatar"},
        ).status_code
        == 422
    )


def test_bookmark_pages_are_bounded_stable_and_account_scoped(field):
    client, (author, reader, other), staff, store = field
    owner = client.get(ROOT + "/me", headers=reader).json()["id"]
    stranger = client.get(ROOT + "/me", headers=other).json()["id"]
    with store.transaction() as db:
        db.executemany(
            "INSERT INTO publications(id,owner,channel,status,display,species,day,created) "
            "VALUES(?,'observer','post',?,'{}','','','2026-12-04T08:00:00Z')",
            [(f"page-{n:03}", "approved") for n in range(137)]
            + [("page-pending", "pending"), ("page-withdrawn", "withdrawn"), ("other-only", "approved")],
        )
        db.executemany(
            "INSERT INTO reactions(owner,post,kind) VALUES(?,?,'bookmark')",
            [(owner, f"page-{n:03}") for n in range(137)]
            + [(owner, "page-pending"), (owner, "page-withdrawn"), (stranger, "other-only")],
        )
    ids, offset = [], 0
    while True:
        response = client.get(ROOT + "/bookmarks", headers=reader, params={"limit": 20, "offset": offset})
        assert response.status_code == 200
        page = response.json()
        assert page["pagination"] == 1 and page["total"] == 137
        assert len(page["items"]) <= 20
        ids.extend(row["id"] for row in page["items"])
        assert page["nextOffset"] == offset + len(page["items"])
        if not page["hasMore"]:
            break
        offset = page["nextOffset"]
    assert ids == [f"page-{n:03}" for n in range(136, -1, -1)]
    assert len(set(ids)) == 137
    assert len(client.get(ROOT + "/bookmarks", headers=reader).json()["items"]) == 100
    assert client.get(ROOT + "/bookmarks", headers=other).json()["items"][0]["id"] == "other-only"
    assert client.get(ROOT + "/bookmarks", headers=reader, params={"offset": 9999}).json()["items"] == []
    assert client.get(ROOT + "/bookmarks", params={"limit": 20}).status_code == 401
    for params in ({"limit": 0}, {"limit": 101}, {"offset": -1}, {"offset": 10001}):
        assert client.get(ROOT + "/bookmarks", headers=reader, params=params).status_code == 422


def test_badge_rules_explain_real_progress_without_replacing_unknown_earned_dates(field):
    client, (owner, _reader, _other), _admin, store = field
    before = client.get(ROOT + "/me", headers=owner).json()
    assert all(row["description"] and row["earnedAt"] is None for row in before["catalog"])
    assert all(row["earnedAtSource"] == "unrecorded" for row in before["catalog"])
    member = before["id"]
    with store.transaction() as db:
        db.execute(
            "INSERT INTO sightings VALUES(?,?,?,?,?)",
            ("past-observation", member, "past-reference", "{}", "2026-01-02T01:02:00+00:00"),
        )
    after = client.get(ROOT + "/me", headers=owner).json()
    first = next(row for row in after["catalog"] if row["name"] == "初次记录")
    assert first["earned"] and first["current"] == first["goal"] == 1
    assert first["earnedAt"] and first["earnedAtSource"] == "event"
    assert not first["earnedAt"].startswith("2026-01-02")
    cumulative = next(row for row in after["catalog"] if row["name"] == "三日不辍")
    assert "不要求连续" in cumulative["description"]


@pytest.mark.parametrize("encoding", ["WEBP", "PNG"])
def test_approved_sticker_retains_alpha_without_metadata_or_hidden_colour(field, encoding):
    client, (_, sender, _), staff, _ = field
    route = ROOT + "/publications/" + publish_forum(field)
    sticker = Image.new("RGBA", (120, 80), (1, 2, 3, 0))
    sticker.paste((15, 45, 25, 128), (20, 10, 100, 70))
    output = BytesIO()
    exif = Image.Exif()
    exif[270] = "never publish this"
    sticker.save(output, encoding, lossless=True, exif=exif.tobytes())
    result = client.post(ROOT + "/media", headers=sender, files={"file": ("bird", output.getvalue())})
    assert result.status_code == 201
    photo_id = result.json()["id"]
    assert client.get(ROOT + "/media/" + photo_id, headers=sender).headers["content-type"] == "image/png"
    reply = client.post(
        route + "/replies", headers=sender, json={"body": "", "media": [photo_id], "reference": "alpha-demo"}
    ).json()["id"]
    url = route + "/replies/" + reply + "/photos/0"
    assert client.get(url).status_code == 404
    client.post(ROOT + "/moderation/" + reply, headers=staff, json={"status": "approved"})
    response = client.get(url)
    assert response.headers["content-type"] == "image/png"
    with Image.open(BytesIO(response.content)) as img:
        assert img.size == (120, 80)
        assert img.getpixel((0, 0)) == (0, 0, 0, 0)
        assert img.getpixel((60, 40))[3] == 128
        assert not img.getexif()


def test_guest_bio_requires_explicit_signed_post_and_review(field):
    client, (author, reader, _), staff, _store = field
    profile = {"handle": "tit001", "nickname": "山雀", "bio": "常去湖边看鸟"}
    client.put(ROOT + "/account", headers=author, json=profile).raise_for_status()
    data = {"body": "公开观察", "channels": ["post"]}
    for flags in ({}, {"anonymous": False}):
        result = client.post(ROOT + "/previews", headers=author, json={**data, **flags})
        assert "publicBio" not in result.json()["display"]["post"]
    data["share_profile"] = True
    assert client.post(ROOT + "/previews", headers=author, json=data).status_code == 422
    data["anonymous"] = False
    preview = client.post(ROOT + "/previews", headers=author, json=data).json()
    assert preview["display"]["post"]["publicBio"] == profile["bio"]
    post = client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]})
    pid = post.json()["items"][0]["id"]
    url = ROOT + "/publications/" + pid
    assert profile["bio"] not in client.get(url).text
    client.post(ROOT + "/moderation/" + pid, headers=staff, json={"status": "approved"}).raise_for_status()
    client.put(ROOT + "/account", headers=author, json={**profile, "bio": "新简介"}).raise_for_status()
    for headers in ({}, reader):
        viewed = client.get(url, headers=headers).json()
        assert viewed["publicBio"] == profile["bio"] and viewed["publicName"] == "山雀"
        assert "handle" not in viewed and "bookmarks" not in viewed


def test_showcase_bird_frame_is_optional_and_kept_by_legacy_clients(field):
    client, (author, viewer, _), _, store = field
    owner = client.put(
        ROOT + "/account", headers=author, json={"handle": "bird27", "nickname": "观鸟"}
    ).json()["id"]
    path = ROOT + "/account/showcase"

    def frame():
        member = client.get(ROOT + "/members/" + owner, headers=viewer).json()
        current = member["showcase"]["layout"]["frame"]
        assert member["profile"]["frame"] == current
        assert client.get(ROOT + "/account", headers=author).json()["profile"]["frame"] == current
        return current

    assert frame() == ""
    for bird in ("whiteeye", "egret", "robin", "kingfisher", "swallow", "finch"):
        assert client.put(path, headers=author, json={"frame": bird}).is_success
        assert frame() == bird
    assert client.put(path, headers=author, json={"theme": "lake"}).is_success
    assert not client.put(path, headers=author, json={"frame": "../cover"}).is_success
    assert frame() == "finch"
    with store.transaction() as db:
        row = db.execute("SELECT layout FROM profile_showcases WHERE member=?", (owner,)).fetchone()
        assert "frame" not in json.loads(row[0])
    assert client.put(path, headers=author, json={"frame": ""}).is_success
    assert frame() == ""


def test_portrait_presets_preserve_accounts_and_reject_unrecognized_values(field):
    client, (owner, viewer, _), _, _db = field
    endpoint = ROOT + "/account"
    assert client.get(endpoint, headers=owner).json()["avatarSet"] == "birds-v1"
    identity = client.put(endpoint + "/identity", headers=owner).json()
    assert identity["avatarSet"] == "birds-v1"
    member = ROOT + "/members/" + identity["id"]
    choices = ["owl", "finch", "leaf", "mountain", "water", "letter"]
    choices += [
        "bird-whiteeye",
        "bird-snowtit",
        "bird-kingfisher",
        "bird-sparrow",
        "bird-swallow",
        "bird-owlet",
        "bird-egret",
        "bird-robin",
        "bird-magpie",
        "bird-bluetail",
        "bird-mandarin",
        "bird-barnowl",
        "bird-greattit",
        "bird-duckling",
        "bird-crane",
        "bird-hoopoe",
    ]
    for avatar in choices:
        profile = {"nickname": "湖边", "avatar": avatar, "discoverable": False, "bookmarks": "friends"}
        client.put(endpoint, headers=owner, json=profile).raise_for_status()
        saved = client.get(endpoint, headers=owner).json()["profile"]
        assert saved["avatar"] == avatar and saved["handle"] == identity["birdNumber"]
        assert saved["discoverable"] == 0 and saved["bookmarks"] == "friends"
        assert client.get(member, headers=viewer).json()["profile"]["avatar"] == avatar
    # Older profile editors may only send the name and omit the avatar entirely.
    client.put(endpoint, headers=owner, json={"nickname": "林间"}).raise_for_status()
    for invalid in ("bird-unknown", "../owl", "/assets/avatars/owl.png", "", None):
        result = client.put(endpoint, headers=owner, json={"nickname": "无效", "avatar": invalid})
        assert result.status_code == 422
    saved = client.get(endpoint, headers=owner).json()["profile"]
    assert saved["nickname"] == "林间" and saved["avatar"] == "bird-hoopoe"


def test_forum_portraits_and_explicit_byline_changes(field):
    client, (author, reader, _), staff, store = field
    profile = {"handle": "lake625", "nickname": "法棍", "avatar": "bird-owlet", "bio": "私人说明"}
    owner = client.put(ROOT + "/account", headers=author, json=profile).json()["id"]
    client.put(ROOT + "/account/showcase", headers=author, json={"frame": "egret"}).raise_for_status()
    preview = client.post(
        ROOT + "/previews", headers=author, json={"body": "一只鸟", "channels": ["post"], "anonymous": True}
    ).json()
    record = client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]}).json()
    pid = record["items"][0]["id"]
    url = ROOT + "/publications/" + pid
    byline = url + "/byline"
    signing = {"mode": "signed", "expected_name": "法棍"}

    def approve():
        client.post(
            ROOT + "/moderation/" + pid, headers=staff, json={"status": "approved"}
        ).raise_for_status()

    def anonymous():
        row = client.get(url, headers=reader).json()
        assert row["memberId"] is None and row["publicName"] == "匿名鸟友"
        assert not any(k in row for k in ("avatar", "frame", "publicBio"))
        assert not row["canChangeByline"]

    assert client.put(byline, headers=author, json=signing).status_code == 404
    approve()
    anonymous()
    assert client.get(url, headers=author).json()["canChangeByline"]
    assert client.put(byline, json=signing).status_code in (401, 403)
    assert client.put(byline, headers=reader, json=signing).status_code == 404
    assert client.put(byline, headers=author, json={**signing, "memberId": owner}).status_code == 422
    assert client.put(byline, headers=author, json={"mode": "signed"}).status_code == 409
    assert client.put(byline, headers=author, json={**signing, "expected_name": "旧名"}).status_code == 409
    anonymous()
    reply = client.post(url + "/replies", headers=author, json={"body": "测试", "reference": "a-reply"})
    reply.raise_for_status()
    pending = client.get(url, headers=author).json()["replies"][0]
    assert pending["avatar"] == "bird-owlet" and pending["frame"] == "egret"
    assert client.get(url, headers=reader).json()["replies"] == []
    assert client.put(byline, headers=author, json=signing).json()["status"] == "pending"
    assert client.get(url, headers=reader).status_code == 404
    approve()
    assert client.get(ROOT + "/posts").json()["items"][0]["frame"] == "egret"
    profile.update(nickname="新昵称", avatar="owl")
    client.put(ROOT + "/account", headers=author, json=profile).raise_for_status()
    client.put(ROOT + "/account/showcase", headers=author, json={"frame": ""}).raise_for_status()
    view = client.get(url, headers=reader).json()
    assert view["memberId"] == owner and view["publicName"] == "法棍"
    assert view["avatar"] == "owl" and view["frame"] == "" and "publicBio" not in view
    with store.transaction() as db:
        db.execute(
            "UPDATE publications SET display=json_set(display,'$.publicBio','说明') WHERE id=?", (pid,)
        )
    assert client.put(byline, headers=author, json={"mode": "anonymous"}).json()["status"] == "approved"
    anonymous()
    for column, value in (("channel", "map"), ("channel", "post"), ("status", "withdrawn")):
        with store.transaction() as db:
            db.execute(f"UPDATE publications SET {column}=? WHERE id=?", (value, pid))
            if value == "post":
                db.execute(
                    "UPDATE publications SET display=json_set(display,'$.book','book') WHERE id=?", (pid,)
                )
        expected = 409 if value == "post" else 404
        assert client.put(byline, headers=author, json=signing).status_code == expected


def test_revision_privacy_queue_and_account_boundaries(field):
    client, (author, reader, other), staff, _ = field
    profile = {"handle": "birder8", "nickname": "林间客", "bio": "湖边散步", "avatar": "owl"}
    client.put(ROOT + "/account", headers=author, json=profile).raise_for_status()
    client.put(ROOT + "/account/showcase", headers=author, json={"frame": "finch"}).raise_for_status()
    client.put(
        ROOT + "/account", headers=reader, json={"handle": "bird09", "nickname": "读者"}
    ).raise_for_status()
    client.put(ROOT + "/account/showcase", headers=reader, json={"frame": "robin"}).raise_for_status()
    data = BytesIO()
    Image.new("RGB", (90, 50), "green").save(data, "PNG")
    media = client.post(
        ROOT + "/media", headers=author, files={"file": ("bird.png", data.getvalue())}
    ).json()["id"]
    draft = {
        "channels": ["post"],
        "body": "请问是什么鸟",
        "anonymous": False,
        "share_profile": True,
        "identification_help": True,
        "share_photo": True,
        "media": media,
        "gallery": [{"media": media}],
    }
    preview = client.post(ROOT + "/previews", headers=author, json=draft).json()
    pid = client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]}).json()[
        "items"
    ][0]["id"]
    path = ROOT + "/publications/" + pid
    edit = path + "/edit"
    review = ROOT + "/moderation/" + pid

    def version():
        q = client.get(ROOT + "/moderation", headers=staff).json()["publications"]
        return next(i for i in q if i["id"] == pid)["reviewVersion"]

    def approve(**extra):
        return client.post(review, headers=staff, json={"status": "approved", **extra})

    approve().raise_for_status()
    assert client.get(edit, headers=other).status_code == 404
    assert not client.get(edit).is_success
    assert client.get(path, headers=author).json()["canEditPost"]
    assert client.get(ROOT + "/mine", headers=author).json()["items"][0]["canEditPost"]
    before = client.get(path, headers=reader).json()
    assert "canEditPost" not in before
    assert before["avatar"] == "owl" and before["frame"] == "finch" and before["publicBio"] == profile["bio"]
    original = client.get(path + "/photos/0").content
    bird = client.get("/api/v1/species", params={"limit": 1}).json()["items"][0]["id"]
    client.put(path + "/identification/vote", headers=reader, json={"species": bird}).raise_for_status()
    root = approved_reply(field, pid, reader, "root")
    approved_reply(field, pid, reader, "nested", root)
    state = client.get(edit, headers=author).json()
    change = {"version": state["version"], "title": "已更正", "body": "湖边见到的鸟", "anonymous": True}
    assert client.put(edit, headers=other, json=change).status_code == 404
    assert client.put(edit, headers=author, json={**change, "body": "  "}).status_code == 422
    assert client.put(edit, headers=author, json=change).json()["status"] == "pending"
    assert client.get(path, headers=reader).status_code == 404
    assert client.get(path + "/photos/0").status_code == 404
    assert client.put(edit, headers=author, json=change).status_code == 409
    stale = version()
    change.update(version=client.get(edit, headers=author).json()["version"], title="水边")
    client.put(edit, headers=author, json=change).raise_for_status()
    assert approve().status_code == approve(reviewVersion=stale).status_code == 409
    approve(reviewVersion=version()).raise_for_status()
    after = client.get(path, headers=reader).json()
    assert after["memberId"] is None and after["anonymous"] and after["publicName"] == "匿名鸟友"
    assert not {"avatar", "frame", "publicBio", "_reviewVersion", "reviewVersion"}.intersection(after)
    assert len(after["replies"]) == 2 and all(r["frame"] == "robin" for r in after["replies"])
    assert after["poll"]["total"] == 1 and client.get(path + "/photos/0").content == original
    change.update(version=client.get(edit, headers=author).json()["version"], anonymous=False)
    assert client.put(edit, headers=author, json=change).status_code == 422
    change["confirm_attribution"] = True
    client.put(ROOT + "/account", headers=author, json={**profile, "nickname": "新署名"}).raise_for_status()
    assert client.put(edit, headers=author, json=change).status_code == 409
    change.update(version=client.get(edit, headers=author).json()["version"])
    client.put(edit, headers=author, json=change).raise_for_status()
    approve(reviewVersion=version()).raise_for_status()
    restored = client.get(path, headers=other).json()
    assert restored["publicName"] == "新署名" and "publicBio" not in restored
    client.delete(path, headers=author).raise_for_status()
    assert client.get(edit, headers=author).status_code == 404


def test_cover_round_trip_is_versioned_and_authenticated(field):
    client, (owner, reader, _), _, _ = field
    member = client.put(
        ROOT + "/account", headers=owner, json={"handle": "bird16", "nickname": "测试"}
    ).json()["id"]
    path = ROOT + "/account/showcase/cover"
    previous = None
    for colour in ["orange", "red"]:
        data = BytesIO()
        Image.new("RGB", (250, 160), colour).save(data, "PNG")
        saved = client.post(
            path,
            headers=owner,
            data={"layout": '{"focus":67}'},
            files={"file": ("cover.png", data.getvalue())},
        )
        assert saved.status_code == 201
        show = client.get(ROOT + "/members/" + member, headers=owner).json()["showcase"]
        assert show == saved.json() and show["layout"]["focus"] == 67
        url = show["coverImage"]
        assert url.endswith("/cover/" + show["layout"]["coverPhoto"])
        assert not client.get(url).is_success
        for headers in (owner, reader):
            photo = client.get(url, headers=headers)
            assert photo.status_code == 200 and photo.headers["content-type"] == "image/jpeg"
            assert photo.content[:2] == bytes([255, 216]) and photo.content[-2:] == bytes([255, 217])
        if previous:
            assert url != previous and client.get(previous, headers=owner).status_code == 404
        previous = url


def test_personal_avatar_ownership_revision_and_retirement(field):
    client, (owner, viewer, _), _, _store = field
    route = ROOT + "/account"
    account = client.put(route + "/identity", headers=owner).json()
    assert account["portraitUpload"]
    before = account["profile"]["avatar"]

    def upload(user, size):
        buf = BytesIO()
        Image.new("RGB", size, "orange").save(buf, "PNG")
        files = {"file": ("bird.png", buf.getvalue(), "image/png")}
        return client.post(ROOT + "/media", headers=user, files=files).json()["id"]

    def update(key, old=before):
        data = {"nickname": "小林", "avatarMedia": key, "expectedAvatar": old}
        return client.put(route, headers=owner, json=data)

    assert update(upload(viewer, (640, 640))).status_code == 404
    assert update(upload(owner, (640, 480))).status_code == 422
    key = upload(owner, (640, 640))
    update(key).raise_for_status()
    avatar = client.get(route, headers=owner).json()["profile"]["avatar"]
    assert avatar.startswith("portrait:") and key not in avatar
    source = ROOT + "/portraits/" + avatar.split(":")[1]
    assert client.get(source).status_code in (401, 403)
    photo = client.get(source, headers=viewer)
    with Image.open(BytesIO(photo.content)) as image:
        assert image.size == (512, 512) and not image.getexif()
    assert update(key).status_code == 409
    client.put(route, headers=owner, json={"nickname": "小青"}).raise_for_status()
    assert client.get(route, headers=owner).json()["profile"]["avatar"] == avatar
    client.put(route, headers=owner, json={"nickname": "小青", "avatar": "owl"}).raise_for_status()
    assert client.get(source, headers=viewer).status_code == 404


def test_search_is_opt_in_and_unrelated_saves_preserve_the_owners_choices(field):
    client, (owner, viewer, _), _, _store = field

    def save(user, **fields):
        reply = client.put(ROOT + "/account", headers=user, json=fields)
        assert reply.status_code == 200

    def visible():
        result = client.get(ROOT + "/members", headers=viewer, params={"q": "Lake987"})
        assert result.status_code == 200
        return bool(result.json()["items"])

    def privacy():
        profile = client.get(ROOT + "/account", headers=owner).json()["profile"]
        return bool(profile["discoverable"]), profile["dm"], profile["bookmarks"]

    save(viewer, nickname="旁观者")
    save(owner, handle="Lake987", nickname="湖畔")
    assert privacy() == (False, "friends", "private")
    assert not visible()
    save(owner, nickname="湖畔", discoverable=True, dm="everyone", bookmarks="friends")
    save(owner, nickname="改名")
    assert visible()
    assert privacy() == (True, "everyone", "friends")
    save(owner, nickname="改名", discoverable=False)
    assert not visible()
    assert privacy() == (False, "everyone", "friends")
