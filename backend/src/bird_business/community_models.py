from datetime import date as CalendarDate
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Key = Annotated[str, Field(min_length=1, max_length=128)]
Text = Annotated[str, Field(min_length=1, max_length=2000)]
Label = Annotated[str, Field(max_length=100)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Point(Input):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    system: Literal["GCJ-02", "WGS84"]


class Camera(Input):
    device: Label = ""
    make: Label = ""
    model: Label = ""
    exposure: Label = ""
    aperture: Label = ""
    iso: Label = ""
    focal: Label = ""
    resolution: Label = ""
    lens: Label = ""
    whiteBalance: Label = ""
    exposureBias: Label = ""
    metering: Label = ""
    flash: Label = ""
    lighting: Label = ""
    focusMode: Label = ""


class ObservationText(Input):
    revision: str = Field(pattern=r"^[a-f0-9]{64}$")
    place: Label
    note: str = Field(max_length=2000)


class Sighting(Input):
    reference: Key
    species: Key | None = None
    analysis: Key | None = None
    target: int | None = Field(None, ge=1)
    media: Key | None = None
    date: CalendarDate | None = None
    time: str = Field("", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$|^$")
    place: Label = ""
    point: Point | None = None
    camera: Camera = Field(default_factory=Camera)
    note: str = Field("", max_length=2000)


MAX_POST_IMAGES = 9
MAX_POST_JOURNALS = 3


class GalleryImage(Input):
    media: Key
    kind: Literal["photo", "journal"] = "photo"
    label: Label = "照片"
    manual_camera: Camera = Field(default_factory=Camera)


class Preview(Input):
    clip: Key | None = None
    clips: list[Key] = Field(default_factory=list, max_length=3)
    media_owner: str | None = Field(default=None, pattern=r"^bird_[a-f0-9]{32}$")
    clip_consent: bool = False
    book: Key | None = None
    location_precision: Literal["approximate", "selected"] = "approximate"
    identification_help: bool = False
    species_tags: list[Key] = Field(default_factory=list, max_length=5)
    species: Key | None = None
    external: Key | None = None
    sighting: Key | None = None
    media: Key | None = None
    gallery: list[GalleryImage] = Field(default_factory=list, max_length=MAX_POST_IMAGES)
    title: Label = ""
    body: str = Field("", max_length=2000)
    anonymous: bool = True
    share_profile: bool = False
    share_camera: bool = False
    share_date: bool = False
    share_photo: bool = False
    channels: set[Literal["post", "map"]] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_content(self):
        if self.share_profile and (self.anonymous or "post" not in self.channels):
            raise ValueError("profile sharing requires a signed discussion")
        if self.book and (
            self.channels != {"post"}
            or self.anonymous
            or self.sighting
            or self.external
            or self.gallery
            or self.clip
            or self.clips
            or self.media
            or self.share_photo
            or self.identification_help
        ):
            raise ValueError(
                "whole book requires an attributed standalone discussion without photo attachments"
            )
        if self.clip and self.clips or len(set(self.clips)) != len(self.clips):
            raise ValueError("clip selections must be distinct and use one contract")
        if self.clips and (not self.media_owner or len(self.clips) + len(self.gallery) > 3):
            raise ValueError("multi-clip media must bind the displayed owner")
        if (self.clip or self.clips) and (
            not self.clip_consent
            or self.channels != {"post"}
            or self.media
            or self.sighting
            or self.external
            or self.book
            or self.share_camera
            or self.share_date
            or any(image.kind != "photo" for image in self.gallery)
        ):
            raise ValueError("one consented clip allows only a standalone discussion and plain photos")
        if self.species_tags and "post" not in self.channels:
            raise ValueError("species tags require a discussion post")
        if self.gallery:
            if not self.share_photo or self.sighting or self.channels != {"post"}:
                raise ValueError("gallery requires a discussion post with shared photos")
            if self.media and self.media != self.gallery[0].media:
                raise ValueError("cover must be the first gallery image")
            if sum(image.kind == "journal" for image in self.gallery) > MAX_POST_JOURNALS:
                raise ValueError("too many journal images")
        if self.species and (self.sighting or self.external or self.channels != {"post"}):
            raise ValueError("topic species applies only to standalone discussion posts")
        if not self.sighting and not self.body.strip():
            raise ValueError("a sighting or message is required")
        return self


class PostRevision(Input):
    version: Key
    title: Label
    body: str = Field(max_length=2000)
    anonymous: bool = Field(strict=True)
    confirm_attribution: bool = Field(default=False, strict=True)


class PostByline(Input):
    mode: Literal["anonymous", "signed"]
    expected_name: str | None = Field(None, min_length=1, max_length=24)


class Submit(Input):
    preview: Key


class Reply(Input):
    identification_vote: bool = False
    clips: list[Key] = Field(default_factory=list, max_length=3)
    clip_consent: bool = False
    media_owner: str | None = Field(default=None, pattern=r"^bird_[a-f0-9]{32}$")
    body: str = Field(default="", max_length=2000)
    media: list[Key] = Field(default_factory=list, max_length=3)
    reference: Key
    species: Key | None = None
    parentId: Key | None = None

    @model_validator(mode="after")
    def require_reply_content(self):
        if not self.body.strip() and not self.media and not self.clips:
            raise ValueError("reply needs text or photos")
        if self.clips and (
            not self.clip_consent
            or not self.media_owner
            or len(set(self.clips)) != len(self.clips)
            or len(self.media) + len(self.clips) > 3
        ):
            raise ValueError("consented reply media must bind one owner and at most three items")
        if len(set(self.media)) != len(self.media):
            raise ValueError("reply photos must be distinct")
        return self


class JournalCard(Input):
    kind: Literal["journal"]
    media: Key
    title: str = Field(min_length=1, max_length=100)


class ReferenceCard(Input):
    kind: Literal["observation", "post", "publication"]
    id: Key


class BookCard(Input):
    kind: Literal["book"]
    id: Key


class LocationCard(Input):
    kind: Literal["location"]
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class MediaItem(Input):
    kind: Literal["photo", "audio", "video"]
    id: Key


class MediaCard(Input):
    kind: Literal["media"]
    owner: str = Field(pattern=r"^bird_[a-f0-9]{32}$")
    items: list[MediaItem] = Field(min_length=1, max_length=3)

    @model_validator(mode="after")
    def distinct_items(self):
        if len({item.id for item in self.items}) != len(self.items):
            raise ValueError("media items must be distinct")
        return self


class Message(Input):
    body: Text
    reference: Key
    card: (
        Annotated[
            JournalCard | ReferenceCard | LocationCard | BookCard | MediaCard, Field(discriminator="kind")
        ]
        | None
    ) = None
    replyTo: Key | None = None


class MessageReaction(Input):
    emoji: Literal["like", "love", "laugh", "wow", "sad", "bird"]


class Report(Input):
    reason: Text


class Decision(Input):
    reviewVersion: Key | None = None
    status: Literal["approved", "rejected"]


class Adopt(Input):
    reply: Key


class BirdChoice(Input):
    species: Key
