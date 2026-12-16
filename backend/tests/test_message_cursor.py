import pytest
from test_community import ROOT, field  # noqa: F401


@pytest.mark.parametrize("kind", ["direct", "group"])
@pytest.mark.parametrize("count", [60, 61, 121])
def test_history_cursor_keeps_tied_messages_and_has_more(field, kind, count):  # noqa: F811
    client, users, _, store = field
    ids = [
        client.put(ROOT + "/account", headers=user, json={"nickname": "鸟友", "handle": f"paging{i}"}).json()[
            "id"
        ]
        for i, user in enumerate(users)
    ]
    stamp = "2090-03-01T12:00:00.123456+00:00"
    keys = [f"msg_{i:032x}" for i in range(count)]
    if kind == "group":
        room = client.post(
            ROOT + "/groups", headers=users[0], json={"name": "清晨", "reference": "ties"}
        ).json()["id"]
        route = ROOT + "/groups/" + room
        with store.transaction() as db:
            db.executemany(
                "INSERT INTO group_messages VALUES(?,?,?,?,?,?)",
                [(key, room, ids[0], "问候", stamp, key) for key in keys],
            )
            db.execute(
                "INSERT INTO group_messages VALUES(?,?,?,?,?,?)",
                ("old", room, ids[0], "入群前", "2000-01-01", "old"),
            )
        assert client.get(route, headers=users[1]).status_code in (403, 404)
    else:
        route = ROOT + "/messages/" + ids[1]
        with store.transaction() as db:
            db.executemany(
                "INSERT INTO messages VALUES(?,?,?,?,?,?)",
                [(key, ids[i % 2], ids[(i + 1) % 2], "问候", stamp, key) for i, key in enumerate(keys)],
            )
            db.execute(
                "INSERT INTO messages VALUES(?,?,?,?,?,?)", ("other", ids[2], ids[0], "其他", stamp, "other")
            )
    previous = []
    cursor = {}
    while True:
        data = client.get(route, headers=users[0], params=cursor).json()
        page = data["items"]
        assert 0 < len(page) <= 60
        previous = [row["id"] for row in page] + previous
        assert data["hasMore"] is (len(previous) < count)
        if not data["hasMore"]:
            break
        cursor = {"before": page[0]["created"], "before_id": page[0]["id"]}
    assert previous == keys
    legacy = client.get(route, headers=users[0], params={"before": stamp}).json()
    assert legacy["items"] == [] and not legacy["hasMore"]
