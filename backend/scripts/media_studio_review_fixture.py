"""Controlled review states derived from the real local HTTP/normalizer regression database."""

import base64
import json
from pathlib import Path

from bird_business.admin import publication_row
from bird_business.admin_data import overview


def save(app, target):
    counts = {"observation": 1, "post": 1, "map": 0, "reply": 1, "reports": 1, "history": 0}
    value = {"overview": overview(app.state.community), "photos": {}, "media": {}}
    with app.state.community.transaction() as db:
        post = db.execute("SELECT * FROM publications WHERE channel='post' LIMIT 1").fetchone()
        row = publication_row(post)
        value["queue"] = {
            "items": [{"id": post["id"], "channels": [{**row, "channel": "post", "status": "pending"}]}],
            "counts": counts,
            "page": 1,
            "pages": 1,
        }
        reply = db.execute("SELECT * FROM replies LIMIT 1").fetchone()
        clips = [
            json.loads(v[0])
            for v in db.execute(
                "SELECT metadata FROM reply_clips WHERE reply=? ORDER BY position", (reply["id"],)
            )
        ]
        value["replyQueue"] = {
            "items": [
                {
                    "id": reply["id"],
                    "created": reply["created"],
                    "title": "音视频回复",
                    "body": reply["body"],
                    "photo": True,
                    "photoCount": 1,
                    "clips": clips,
                    "clipScope": "replies",
                }
            ],
            "counts": counts,
            "page": 1,
            "pages": 1,
        }
        photo = db.execute(
            "SELECT p.jpeg FROM photos p JOIN reply_media m ON m.media=p.id "
            "JOIN replies r ON r.id=m.reply AND r.owner=p.owner WHERE r.id=?",
            (reply["id"],),
        ).fetchone()[0]
        for identifier in (post["id"], reply["id"]):
            value["photos"][identifier] = [base64.b64encode(photo).decode()]
        message = db.execute("SELECT id,body,created FROM messages LIMIT 1").fetchone()
        reported = {
            "id": message["id"],
            "body": message["body"],
            "created": message["created"],
            "title": "被举报的媒体消息",
            "reasons": ["受控举报样例，未触发任何线上处理"],
            "photo": True,
            "photoCount": 1,
            "clipScope": "messages",
            "clips": [{**c, "position": i + 1} for i, c in enumerate(clips)],
        }
        value["reportQueue"] = {"items": [reported], "counts": counts, "page": 1, "pages": 1}
        value["photos"][message["id"]] = [base64.b64encode(photo).decode()]
        for scope, identifier, chosen in (
            ("posts", post["id"], json.loads(post["display"])["clips"]),
            ("replies", reply["id"], clips),
            ("messages", message["id"], reported["clips"]),
        ):
            for i, clip in enumerate(chosen):
                raw = db.execute("SELECT data FROM forum_clips WHERE id=?", (clip["id"],)).fetchone()[0]
                value["media"][f"/admin/media-studio/{scope}/{identifier}/{clip.get('position', i)}"] = {
                    "kind": clip["kind"],
                    "data": base64.b64encode(raw).decode(),
                }
    Path(target).write_text(json.dumps(value, ensure_ascii=False))
