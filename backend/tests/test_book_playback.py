"""Playback metadata travels with owned media, without relaxing existing reader permissions."""

import pytest
import test_private_books
from test_private_books import archive, upload

room = test_private_books.room


def playback_archive(*, version=3, patch=None):
    def change(data):
        doc = data["document"]
        doc["id"] = "mix-book"
        data["media"][0]["extension"] = ".mp3"
        doc["elements"] = [
            {
                "id": "music",
                "type": "audio",
                "src": "bird-readonly:media-0",
                "media": {
                    "version": 1,
                    "format": "mp3",
                    "duration": 20,
                    "start": 1,
                    "end": 10,
                    "loop": False,
                    "muted": False,
                    "title": "Music",
                },
            }
        ]
        doc["playback"] = {
            "version": 1,
            "mode": "layered",
            "soundtrack": {"pageId": "mix-book-page", "elementId": "music", "volume": 0.5, "loop": True},
        }
        if patch:
            patch(doc["playback"])

    return archive(version=version, change=change)


def test_v3_soundtrack_book_retains_normal_owner_and_reader_boundaries(room):
    client, (author, reader, _), _, _ = room
    caps = client.get("/api/v1/community/books/capabilities", headers=author)
    assert caps.json()["playbackFileVersion"] == 3
    book, result, _ = upload(client, author, playback_archive())
    assert result.status_code == 200, result.text
    assert result.json()["clips"] == 1
    assert client.get("/api/v1/community/books/" + book, headers=reader).status_code == 404


@pytest.mark.parametrize(
    "patch",
    [
        lambda p: p.update(version=True),
        lambda p: p.update(mode="anything"),
        lambda p: p.update(src="/private/music.mp3"),
        lambda p: p.update(soundtrack=None),
        lambda p: p["soundtrack"].update(volume=True),
        lambda p: p["soundtrack"].update(volume=2),
        lambda p: p["soundtrack"].update(loop="true"),
        lambda p: p["soundtrack"].update(elementId="unselected"),
        lambda p: p["soundtrack"].update(pageId="other-page"),
        lambda p: p["soundtrack"].update(src="https://outside.example/audio"),
    ],
)
def test_unsafe_or_dangling_playback_never_makes_a_book_readable(room, patch):
    client, (author, _, _), _, _ = room
    _, result, _ = upload(client, author, playback_archive(patch=patch))
    assert result.status_code == 422, result.text


def test_playback_cannot_silently_use_an_older_file_version(room):
    client, (author, _, _), _, _ = room
    _, result, _ = upload(client, author, playback_archive(version=2))
    assert result.status_code == 422, result.text
