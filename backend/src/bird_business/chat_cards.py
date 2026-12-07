import json

from bird_business.chat_metadata import message_access, reaction_summary, reply_summary
from bird_business.community_store import encode, one


def card_request(card):
    return encode(card.model_dump()) if card else None


def same_card(db, message, card):
    row = db.execute("SELECT request FROM chat_cards WHERE message=?", (message,)).fetchone()
    return (row[0] if row else None) == card_request(card)


def save_card(db, message, owner, card):
    if not card:
        return
    media = None
    if card.kind == "media":
        from bird_business.media_studio_store import bind_message

        display = bind_message(db, message, owner, card)
    elif card.kind == "book":
        from bird_business.book_storage import grant_message

        display = grant_message(db, card.id, message, owner)
    elif card.kind == "journal":
        media = one(db, "SELECT id FROM photos WHERE id=? AND owner=?", card.media, owner)[0]
        display = {"title": card.title}
    elif card.kind == "location":
        display = {"title": "地图位置", "latitude": card.latitude, "longitude": card.longitude}
    elif card.kind in {"post", "publication"}:
        one(
            db,
            "SELECT id FROM publications WHERE id=? AND status='approved' "
            "AND (?='publication' OR channel='post')",
            card.id,
            card.kind,
        )
        display = {"title": "社区讨论帖", "id": card.id}
    else:
        payload = json.loads(
            one(db, "SELECT payload FROM sightings WHERE id=? AND owner=?", card.id, owner)[0]
        )
        taxon = db.execute("SELECT name,english FROM taxa WHERE id=?", (payload.get("species"),)).fetchone()
        display = {
            "title": (taxon[0] or taxon[1]) if taxon else "待鉴定观察",
            "date": payload.get("date"),
            "note": payload.get("note", ""),
        }
        media = payload.get("media")
    display.update(kind=card.kind, hasPhoto=bool(media))
    db.execute(
        "INSERT INTO chat_cards VALUES(?,?,?,?)", (message, card_request(card), encode(display), media)
    )


def history_line(db, row, owner=None):
    line = dict(row)
    system = db.execute("SELECT kind FROM group_events WHERE message=?", (row["id"],)).fetchone()
    if system:
        line["system"] = system[0]
    card = db.execute("SELECT display FROM chat_cards WHERE message=?", (row["id"],)).fetchone()
    if card:
        display = json.loads(card[0])
        if display["kind"] == "media":
            from bird_business.media_studio_store import message_summary

            display = message_summary(db, row["id"], owner)
        if display["kind"] == "book":
            from bird_business.book_storage import card_summary

            display = card_summary(db, display, owner)
        if display["kind"] in {"post", "publication"}:
            post = db.execute(
                "SELECT display,channel FROM publications WHERE id=? AND status='approved'", (display["id"],)
            ).fetchone()
            display["available"] = bool(post)
            display["title"] = (
                (json.loads(post[0]).get("title") or "社区讨论帖") if post else "讨论帖已不可见"
            )
            details = json.loads(post[0]) if post else {}
            display["hasPhoto"] = bool(details.get("media") or details.get("gallery"))
            display["contentType"] = (
                "discovery"
                if post and post["channel"] == "map"
                else "journal"
                if details.get("gallery")
                and all(image.get("kind") == "journal" for image in details["gallery"])
                else "post"
            )
        line["card"] = display
    if owner:
        quote = reply_summary(db, row["id"], owner)
        if quote:
            line["reply"] = quote
        line["reactions"] = reaction_summary(db, row["id"], owner)
    return line


def shared_photo(db, message, owner):
    row = message_access(db, message, owner)
    card = one(db, "SELECT display FROM chat_cards WHERE message=?", message)
    display = json.loads(card[0])
    if display["kind"] in {"post", "publication"}:
        post = one(
            db, "SELECT owner,display FROM publications WHERE id=? AND status='approved'", display["id"]
        )
        details = json.loads(post["display"])
        media = (details.get("gallery") or [{"media": details.get("media")}])[0].get("media")
        return one(db, "SELECT jpeg FROM photos WHERE id=? AND owner=?", media, post["owner"])[0]
    return one(
        db,
        "SELECT p.jpeg FROM photos p JOIN chat_cards c ON c.media=p.id WHERE c.message=? AND p.owner=?",
        message,
        row["sender"],
    )[0]
