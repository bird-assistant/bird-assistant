import json

from bird_business.community_store import blocked, encode, missing, one


def card_request(card):
    return encode(card.model_dump()) if card else None


def same_card(db, message, card):
    row = db.execute("SELECT request FROM chat_cards WHERE message=?", (message,)).fetchone()
    return (row[0] if row else None) == card_request(card)


def save_card(db, message, owner, card):
    if not card:
        return
    media = None
    if card.kind == "journal":
        media = one(db, "SELECT id FROM photos WHERE id=? AND owner=?", card.media, owner)[0]
        display = {"title": card.title}
    elif card.kind == "location":
        display = {"title": "地图位置", "latitude": card.latitude, "longitude": card.longitude}
    elif card.kind == "post":
        one(db, "SELECT id FROM publications WHERE id=? AND channel='post' AND status='approved'", card.id)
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


def history_line(db, row):
    line = dict(row)
    system = db.execute("SELECT kind FROM group_events WHERE message=?", (row["id"],)).fetchone()
    if system:
        line["system"] = system[0]
    card = db.execute("SELECT display FROM chat_cards WHERE message=?", (row["id"],)).fetchone()
    if card:
        display = json.loads(card[0])
        if display["kind"] == "post":
            post = db.execute(
                "SELECT display FROM publications WHERE id=? AND status='approved'", (display["id"],)
            ).fetchone()
            display["available"] = bool(post)
            display["title"] = (
                (json.loads(post[0]).get("title") or "社区讨论帖") if post else "讨论帖已不可见"
            )
        line["card"] = display
    return line


def shared_photo(db, message, owner):
    if message.startswith("msg_"):
        row = one(
            db, "SELECT sender,recipient FROM messages WHERE id=? AND ? IN (sender,recipient)", message, owner
        )
        peer = row["recipient"] if row["sender"] == owner else row["sender"]
        if blocked(db, owner, peer):
            raise missing()
    else:
        row = one(
            db,
            "SELECT m.sender FROM group_messages m JOIN group_members g ON g.room=m.room "
            "WHERE m.id=? AND g.member=? AND g.state='joined' AND m.created>=g.joined",
            message,
            owner,
        )
        if blocked(db, owner, row["sender"]):
            raise missing()
    return one(
        db,
        "SELECT p.jpeg FROM photos p JOIN chat_cards c ON c.media=p.id WHERE c.message=? AND p.owner=?",
        message,
        row["sender"],
    )[0]
