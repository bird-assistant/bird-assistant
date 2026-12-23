from __future__ import annotations

import csv
import hashlib
import json
import sqlite3
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from threading import RLock

from bird_business.community_geo import distance_km
from bird_common.errors import ServiceError

SCHEMA = """
CREATE TABLE IF NOT EXISTS trip_requests(owner TEXT NOT NULL,created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS trip_request_time ON trip_requests(created);
CREATE TABLE IF NOT EXISTS trip_turns(owner TEXT NOT NULL, request TEXT NOT NULL, turn TEXT NOT NULL UNIQUE,
 fingerprint TEXT NOT NULL, created TEXT NOT NULL, history TEXT, response TEXT, PRIMARY KEY(owner,request));
CREATE INDEX IF NOT EXISTS trip_turn_time ON trip_turns(created);
CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY, subject TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS bird_quiz(owner TEXT NOT NULL,day TEXT NOT NULL,choice INTEGER,correct INTEGER,
 PRIMARY KEY(owner,day));
CREATE TABLE IF NOT EXISTS bird_badge_pins(owner TEXT PRIMARY KEY,labels TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS taxa(id TEXT PRIMARY KEY, scientific TEXT, name TEXT, english TEXT, family TEXT,
 sensitive INTEGER, version TEXT);
CREATE TABLE IF NOT EXISTS forum_clips(id TEXT PRIMARY KEY,owner TEXT NOT NULL,kind TEXT NOT NULL,
 source_sha TEXT NOT NULL,data BLOB NOT NULL,poster BLOB,metadata TEXT NOT NULL,created TEXT NOT NULL,
 UNIQUE(owner,source_sha,kind));
CREATE INDEX IF NOT EXISTS forum_clip_owner ON forum_clips(owner,created);
CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY, owner TEXT NOT NULL, jpeg BLOB NOT NULL, camera TEXT,
 created TEXT NOT NULL, UNIQUE(owner,id));
CREATE TABLE IF NOT EXISTS sightings(id TEXT PRIMARY KEY, owner TEXT NOT NULL, ref TEXT NOT NULL,
 payload TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(owner,ref));
CREATE INDEX IF NOT EXISTS sighting_owner ON sightings(owner,created);
CREATE TABLE IF NOT EXISTS previews(id TEXT PRIMARY KEY, owner TEXT NOT NULL, sighting TEXT,
 payload TEXT NOT NULL,
 channels TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS publications(id TEXT PRIMARY KEY, owner TEXT NOT NULL, preview TEXT,
 channel TEXT NOT NULL,
 sighting TEXT, status TEXT NOT NULL, display TEXT NOT NULL, species TEXT NOT NULL, lat REAL, lon REAL,
 day TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(preview,channel));
CREATE INDEX IF NOT EXISTS map_view ON publications(channel,status,lat,lon);
CREATE INDEX IF NOT EXISTS species_posts ON publications(species,status,channel,created);
CREATE TABLE IF NOT EXISTS replies(id TEXT PRIMARY KEY, post TEXT NOT NULL, owner TEXT NOT NULL, body TEXT,
 species TEXT, status TEXT NOT NULL, created TEXT NOT NULL, ref TEXT NOT NULL, parent TEXT,
 UNIQUE(owner,ref));
CREATE TABLE IF NOT EXISTS reactions(owner TEXT,post TEXT,kind TEXT, PRIMARY KEY(owner,post,kind));
CREATE INDEX IF NOT EXISTS reactions_post_kind ON reactions(post,kind);
CREATE TABLE IF NOT EXISTS reply_likes(owner TEXT NOT NULL,reply TEXT NOT NULL,
 PRIMARY KEY(owner,reply));
CREATE INDEX IF NOT EXISTS reply_likes_reply ON reply_likes(reply);
CREATE TABLE IF NOT EXISTS reply_pins(post TEXT PRIMARY KEY,reply TEXT NOT NULL,
 owner TEXT NOT NULL,created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS reply_pins_reply ON reply_pins(reply);

CREATE TABLE IF NOT EXISTS reply_media(reply TEXT NOT NULL,position INTEGER NOT NULL,media TEXT NOT NULL,
 PRIMARY KEY(reply,position));
CREATE TABLE IF NOT EXISTS group_events(message TEXT PRIMARY KEY,room TEXT NOT NULL,kind TEXT NOT NULL,
 actor TEXT NOT NULL,detail TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS replies_post_status ON replies(post,status,created);
CREATE TABLE IF NOT EXISTS bird_polls(post TEXT PRIMARY KEY, result TEXT, updated TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS bird_poll_result ON bird_polls(result,post) WHERE result IS NOT NULL;
CREATE TABLE IF NOT EXISTS post_species_tags(post TEXT NOT NULL, species TEXT NOT NULL,
 PRIMARY KEY(post,species));
CREATE INDEX IF NOT EXISTS tagged_discussions ON post_species_tags(species,post);
CREATE VIEW IF NOT EXISTS discussion_species AS
 SELECT post,result AS species FROM bird_polls WHERE result IS NOT NULL
 UNION ALL
 SELECT tags.post,tags.species FROM post_species_tags tags
 WHERE NOT EXISTS (SELECT 1 FROM bird_polls WHERE post=tags.post AND result IS NOT NULL)
 UNION ALL
 SELECT p.id,p.species FROM publications p WHERE p.channel='post' AND p.species!=''
 AND NOT EXISTS (SELECT 1 FROM bird_polls WHERE post=p.id);
CREATE TABLE IF NOT EXISTS bird_votes(post TEXT NOT NULL, member TEXT NOT NULL, species TEXT NOT NULL,
 PRIMARY KEY(post,member));
CREATE INDEX IF NOT EXISTS bird_vote_totals ON bird_votes(post,species);
CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,sender TEXT,recipient TEXT,body TEXT,created TEXT,
 ref TEXT NOT NULL, UNIQUE(sender,ref));
CREATE INDEX IF NOT EXISTS message_recipient ON messages(recipient,created);
CREATE TABLE IF NOT EXISTS blocks(owner TEXT,member TEXT,PRIMARY KEY(owner,member));
CREATE TABLE IF NOT EXISTS reports(owner TEXT,target TEXT,reason TEXT,created TEXT,PRIMARY KEY(owner,target));
CREATE TABLE IF NOT EXISTS decisions(id TEXT PRIMARY KEY,target TEXT,reviewer TEXT,status TEXT,created TEXT);
CREATE TABLE IF NOT EXISTS review_feedback(target TEXT PRIMARY KEY, reason TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS field_photos(species TEXT PRIMARY KEY, metadata TEXT, jpeg BLOB, checked REAL);
CREATE INDEX IF NOT EXISTS published_observation ON publications(owner,sighting,created);
CREATE TABLE IF NOT EXISTS identifications(id TEXT PRIMARY KEY,sighting TEXT,reply TEXT UNIQUE,
 species TEXT,created TEXT);
CREATE TABLE IF NOT EXISTS member_checkins(owner TEXT NOT NULL,day TEXT NOT NULL,created TEXT NOT NULL,
 PRIMARY KEY(owner,day));
CREATE TABLE IF NOT EXISTS profiles(member TEXT PRIMARY KEY, handle TEXT UNIQUE COLLATE NOCASE NOT NULL,
 nickname TEXT NOT NULL, avatar TEXT NOT NULL, bio TEXT NOT NULL, discoverable INTEGER NOT NULL,
 dm TEXT NOT NULL, bookmarks TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS friendships(first TEXT, second TEXT, requester TEXT NOT NULL, state TEXT NOT NULL,
 created TEXT NOT NULL, PRIMARY KEY(first,second));
CREATE INDEX IF NOT EXISTS friends_second ON friendships(second,state);
CREATE TABLE IF NOT EXISTS chat_reads(owner TEXT, peer TEXT, stamp TEXT NOT NULL, PRIMARY KEY(owner,peer));
CREATE TABLE IF NOT EXISTS profile_showcases(member TEXT PRIMARY KEY, layout TEXT NOT NULL,
 expires TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS profile_frames(member TEXT PRIMARY KEY,frame TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS member_portraits(
 member TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, jpeg BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS profile_covers(member TEXT PRIMARY KEY,version TEXT NOT NULL,jpeg BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS group_avatars(room TEXT PRIMARY KEY,jpeg BLOB NOT NULL,
 version TEXT NOT NULL,updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bird_groups(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL,
 created TEXT NOT NULL, ref TEXT NOT NULL, UNIQUE(owner,ref));
CREATE TABLE IF NOT EXISTS group_members(room TEXT, member TEXT, state TEXT NOT NULL,
 invited_by TEXT NOT NULL,
 joined TEXT NOT NULL, seen TEXT NOT NULL, PRIMARY KEY(room,member));
CREATE INDEX IF NOT EXISTS group_member_state ON group_members(member,state);
CREATE TABLE IF NOT EXISTS group_messages(id TEXT PRIMARY KEY,room TEXT NOT NULL,sender TEXT NOT NULL,
 body TEXT NOT NULL,created TEXT NOT NULL,ref TEXT NOT NULL,UNIQUE(sender,ref));
CREATE INDEX IF NOT EXISTS group_history ON group_messages(room,created);
CREATE TABLE IF NOT EXISTS chat_cards(message TEXT PRIMARY KEY, request TEXT NOT NULL,
 display TEXT NOT NULL, media TEXT);
CREATE TABLE IF NOT EXISTS chat_replies(message TEXT PRIMARY KEY,target TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chat_reactions(message TEXT NOT NULL,owner TEXT NOT NULL,
 emoji TEXT NOT NULL,created TEXT NOT NULL,PRIMARY KEY(message,owner));
CREATE TABLE IF NOT EXISTS chat_subscriptions(owner TEXT,kind TEXT,target TEXT,openid TEXT NOT NULL,
 template TEXT NOT NULL,environment TEXT NOT NULL,PRIMARY KEY(owner,kind,target));
CREATE INDEX IF NOT EXISTS subscribed_chat ON chat_subscriptions(kind,target);
CREATE TABLE IF NOT EXISTS chat_mutes(owner TEXT,kind TEXT,target TEXT,PRIMARY KEY(owner,kind,target));
CREATE TABLE IF NOT EXISTS chat_wechat_permissions(owner TEXT PRIMARY KEY,openid TEXT NOT NULL,
 template TEXT NOT NULL,environment TEXT NOT NULL,credits INTEGER NOT NULL CHECK(credits>=0));
CREATE TABLE IF NOT EXISTS chat_deliveries(message TEXT,owner TEXT,kind TEXT,target TEXT,sender TEXT,
 openid TEXT,template TEXT,environment TEXT NOT NULL,attempt INTEGER DEFAULT 0,ready REAL DEFAULT 0,
 PRIMARY KEY(message,owner));
"""


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="microseconds")


def uid(prefix: str) -> str:
    return prefix + "_" + uuid.uuid4().hex


def encode(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def missing() -> ServiceError:
    return ServiceError("NOT_FOUND", "record unavailable", 404)


def member_card(db, member):
    profile = db.execute(
        "SELECT p.member id,p.nickname,p.handle,p.handle AS birdNumber,p.avatar,p.bio,"
        "COALESCE(f.frame,'') AS frame FROM profiles p "
        "LEFT JOIN profile_frames f ON f.member=p.member WHERE p.member=?",
        (member,),
    ).fetchone()
    return (
        dict(profile)
        if profile
        else dict(id=member, nickname="鸟友 " + member[-6:], handle="", avatar="owl", bio="")
    )


def relationship(db, owner, peer):
    row = db.execute(
        "SELECT requester,state FROM friendships WHERE first=? AND second=?", sorted((owner, peer))
    ).fetchone()
    if not row or row["state"] == "friends":
        return "friends" if row else "none"
    return "outgoing" if row["requester"] == owner else "incoming"


def blocked(db, owner, peer):
    return (
        db.execute(
            "SELECT 1 FROM blocks WHERE (owner=? AND member=?) OR (owner=? AND member=?)",
            (owner, peer, peer, owner),
        ).fetchone()
        is not None
    )


def one(db: sqlite3.Connection, sql: str, *args: object) -> sqlite3.Row:
    row = db.execute(sql, args).fetchone()
    if row is None:
        raise missing()
    return row


class CommunityStore:
    def __init__(self, database: Path, catalog: Path):
        self.path = database
        self.catalog_dir = catalog.parent
        self.gallery_dir = database.parent / "guide-gallery"
        with catalog.open(encoding="utf-8-sig", newline="") as source:
            self.guide_orders = {}
            self.ebird_codes = {}
            for row in csv.DictReader(source):
                if row["enabled"].lower() == "true":
                    self.guide_orders[row["species_id"]] = row.get("order", "")
                    self.ebird_codes[row["species_id"]] = row.get("ebird_code", "")
        self._growth_ready = False
        self.lock = RLock()
        self.db = sqlite3.connect(str(database), timeout=10, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.create_function("distance_km", 4, distance_km, deterministic=True)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript(SCHEMA)
        with self.transaction() as db:
            if "pooled" not in {row["name"] for row in db.execute("PRAGMA table_info(chat_deliveries)")}:
                db.execute("ALTER TABLE chat_deliveries ADD COLUMN pooled INTEGER NOT NULL DEFAULT 0")
            # Additive migration: old replies and their moderation state stay intact.
            if "parent" not in {row["name"] for row in db.execute("PRAGMA table_info(replies)")}:
                db.execute("ALTER TABLE replies ADD COLUMN parent TEXT")
            db.execute("CREATE INDEX IF NOT EXISTS replies_parent ON replies(post,parent,created)")
            if not db.execute("SELECT 1 FROM taxa LIMIT 1").fetchone():
                with catalog.open(encoding="utf-8-sig", newline="") as source:
                    db.executemany(
                        "INSERT INTO taxa VALUES(?,?,?,?,?,?,?)",
                        (
                            (
                                row["species_id"],
                                row["scientific_name"],
                                row["common_name_zh"],
                                row["common_name_en"],
                                row["family"],
                                row["iucn_status"] in {"VU", "EN", "CR"},
                                row["taxon_version"],
                            )
                            for row in csv.DictReader(source)
                            if row["enabled"].lower() == "true"
                        ),
                    )

        from bird_business.account_backup import install as install_backups
        from bird_business.book_storage import install as install_books
        from bird_business.book_web_access import install as install_web
        from bird_business.growth_events import install
        from bird_business.journal_sync_store import install as install_sync
        from bird_business.media_studio_store import install as install_media

        with self.lock, self.db:
            install(self.db)
            install_books(self.db)
            install_web(self.db)
            install_sync(self.db)
            install_backups(self.db)
            install_media(self.db)
        self._growth_ready = True

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        with self.lock, self.db:
            yield self.db
            if self._growth_ready:
                from bird_business.growth_events import flush

                flush(self.db)

    def member(self, subject: str) -> str:
        with self.transaction() as db:
            db.execute("INSERT OR IGNORE INTO members VALUES(?,?)", (uid("bird"), subject))
            return one(db, "SELECT id FROM members WHERE subject=?", subject)["id"]


def identifier(owner: str, data: bytes) -> str:
    return hashlib.sha256(owner.encode() + data).hexdigest()
