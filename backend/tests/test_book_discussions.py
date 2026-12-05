import pytest
import test_private_books as private
from test_private_books import BOOK, ROOT, upload
from test_public_books import PUB, STAFF, public_book, review, submit

room = private.room


def preview(client, author, book, **changes):
    return client.post(
        ROOT + "/previews",
        headers=author,
        json={
            "book": book,
            "title": "沿着水岸慢慢走",
            "body": "和鸟友分享这一本。\n\n可以点卡片翻页。",
            "anonymous": False,
            "channels": ["post"],
            **changes,
        },
    )


def publish(client, author, book):
    result = preview(client, author, book)
    assert result.status_code == 200, result.text
    assert result.json()["display"]["post"]["book"]["available"]
    posted = client.post(ROOT + "/publications", headers=author, json={"preview": result.json()["id"]})
    assert posted.status_code == 201, posted.text
    return result.json(), posted.json()["items"][0]


def approve(client, post):
    return client.post(ROOT + "/moderation/" + post, headers=STAFF, json={"status": "approved"})


def test_book_discussion_requires_two_live_approvals_and_does_not_grant_access(room):
    client, (author, reader, _), _, _ = room
    book, result, _ = upload(client, author)
    assert preview(client, author, book).status_code == 409
    pending = submit(client, author, book, result.json()).json()
    assert preview(client, author, book).status_code == 409
    assert review(client, book, pending).status_code == 200
    first, post = publish(client, author, book)
    assert client.get(ROOT + "/publications/" + post["id"], headers=reader).status_code == 404
    assert approve(client, post["id"]).status_code == 200
    detail = client.get(ROOT + "/publications/" + post["id"], headers=reader).json()
    assert detail["book"]["id"] == book and detail["book"]["available"]
    assert detail["book"]["pages"] == 1 and detail["book"]["allowExport"] is False
    assert "sha256" not in detail["book"] and "revision" not in detail["book"]
    assert detail["body"] == first["display"]["post"]["body"]
    assert client.get(ROOT + "/posts", headers=reader).json()["items"][0]["book"] == detail["book"]
    assert client.put(ROOT + "/publications/" + post["id"] + "/bookmark", headers=reader).status_code == 200
    assert client.get(ROOT + "/bookmarks", headers=reader).json()["items"][0]["book"]["id"] == book
    assert client.delete(PUB + "/" + book, headers=author).status_code == 200
    unavailable = client.get(ROOT + "/publications/" + post["id"], headers=reader).json()["book"]
    assert unavailable["available"] is False and "pages" not in unavailable
    assert unavailable["title"] == "整本已不可公开访问"
    assert client.get(f"{BOOK}/{book}", headers=reader).status_code == 404
    # Post submission retry remains an acknowledgement, never a new public grant.
    again = client.post(ROOT + "/publications", headers=author, json={"preview": first["id"]}).json()
    assert again["items"][0]["id"] == post["id"]


def test_stale_book_binding_is_rejected_at_post_submit_and_moderation(room):
    client, (author, _, _), _, _ = room
    book, meta, _ = public_book(room)
    first, post = publish(client, author, book)
    second = preview(client, author, book).json()
    client.delete(PUB + "/" + book, headers=author)
    assert approve(client, post["id"]).status_code == 409
    pending = submit(client, author, book, meta).json()
    assert review(client, book, pending).status_code == 200
    assert (
        client.post(ROOT + "/publications", headers=author, json={"preview": second["id"]}).status_code == 409
    )
    assert approve(client, post["id"]).status_code == 409
    # A fresh introduction binds the new reviewed public revision.
    _, fresh = publish(client, author, book)
    assert approve(client, fresh["id"]).status_code == 200
    assert first["id"] != second["id"]


def test_public_book_post_never_exposes_hidden_metadata_to_blocked_or_anonymous_reader(room):
    client, (author, reader, _), ids, database = room
    book, _, _ = public_book(room)
    _, post = publish(client, author, book)
    assert approve(client, post["id"]).status_code == 200
    anonymous = client.get(ROOT + "/publications/" + post["id"]).json()["book"]
    assert anonymous["loginRequired"] and not anonymous["available"] and "pages" not in anonymous
    with database.transaction() as db:
        db.execute("INSERT INTO blocks VALUES(?,?)", (ids[0], ids[1]))
    hidden = client.get(ROOT + "/publications/" + post["id"], headers=reader).json()["book"]
    assert not hidden["available"] and "pages" not in hidden and not hidden["loginRequired"]
    assert client.get(f"{BOOK}/{book}/chunks/0", headers=reader).status_code == 404


@pytest.mark.parametrize(
    "changes",
    [
        {"anonymous": True},
        {"channels": ["map"]},
        {"share_photo": True},
        {"identification_help": True},
        {"sighting": "unrelated"},
        {"media": "photo"},
        {"body": "  \n "},
    ],
)
def test_incompatible_book_post_payloads_are_rejected_before_storage(room, changes):
    client, (author, _, _), _, _ = room
    book, _, _ = public_book(room)
    assert preview(client, author, book, **changes).status_code == 422


def test_readers_cannot_attach_another_authors_public_book_to_a_new_post(room):
    client, (_, reader, _), _, _ = room
    book, _, _ = public_book(room)
    assert preview(client, reader, book).status_code == 403


def test_uncertain_book_post_has_read_only_owner_scoped_reconciliation(room):
    client, (author, reader, _), _, database = room
    book, _, _ = public_book(room)
    first = preview(client, author, book).json()
    path = ROOT + "/previews/" + first["id"] + "/submission"
    assert client.get(path, headers=reader).status_code == 404
    assert client.get(path).status_code == 401
    assert client.get(path, headers=author).json() == {"phase": "ready", "items": []}
    with database.transaction() as db:
        assert db.execute("SELECT COUNT(*) FROM publications").fetchone()[0] == 0
    posted = client.post(ROOT + "/publications", headers=author, json={"preview": first["id"]}).json()
    assert client.get(path, headers=author).json() == {"phase": "submitted", **posted}
    client.delete(PUB + "/" + book, headers=author)
    with database.transaction() as db:
        db.execute("UPDATE previews SET created='2000-01-01T00:00:00+00:00' WHERE id=?", (first["id"],))
    # Expiry and book withdrawal never erase a real submission acknowledgement.
    assert client.get(path, headers=author).json() == {"phase": "submitted", **posted}
    assert client.post(ROOT + "/publications", headers=author, json={"preview": first["id"]}).json() == posted


def test_unsubmitted_previews_resolve_expiry_or_withdrawal_without_writing(room):
    client, (author, _, _), _, database = room
    book, _, _ = public_book(room)
    first = preview(client, author, book).json()
    expired = preview(client, author, book).json()
    with database.transaction() as db:
        db.execute("UPDATE previews SET created='2000-01-01T00:00:00+00:00' WHERE id=?", (expired["id"],))
    client.delete(PUB + "/" + book, headers=author)
    for record, phase in [(first, "unavailable"), (expired, "expired")]:
        assert client.get(ROOT + "/previews/" + record["id"] + "/submission", headers=author).json() == {
            "phase": phase,
            "items": [],
        }
    with database.transaction() as db:
        assert db.execute("SELECT COUNT(*) FROM publications").fetchone()[0] == 0


def test_reapproved_book_does_not_reactivate_old_post_binding(room):
    client, (author, reader, _), _, _ = room
    book, meta, _ = public_book(room)
    _, old = publish(client, author, book)
    assert approve(client, old["id"]).status_code == 200
    client.delete(PUB + "/" + book, headers=author)
    pending = submit(client, author, book, meta).json()
    assert review(client, book, pending).status_code == 200
    card = client.get(ROOT + "/publications/" + old["id"], headers=reader).json()["book"]
    assert card["available"] is False and "pages" not in card
    assert card["title"] == "整本已不可公开访问"
    _, fresh = publish(client, author, book)
    assert approve(client, fresh["id"]).status_code == 200
    assert client.get(ROOT + "/publications/" + fresh["id"], headers=reader).json()["book"]["available"]
