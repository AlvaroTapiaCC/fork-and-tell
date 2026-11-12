"""La vitrina del grupo viaja completa al mantenimiento serverless."""

from app.core.config import settings
from app.db import showcase


def test_every_showcase_photo_has_its_file():
    missing = [
        photo.asset
        for photo in showcase.PHOTOS
        if not (showcase.ASSET_DIRECTORY / photo.asset).is_file()
    ]
    assert missing == []


def test_showcase_credits_are_published_with_the_photos():
    assert (showcase.ASSET_DIRECTORY / "CREDITS.md").is_file()


def test_showcase_is_off_unless_requested():
    assert settings.seed_showcase_data is False
