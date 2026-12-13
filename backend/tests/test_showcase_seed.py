from datetime import UTC, datetime

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.pool import StaticPool

from app.db import seed as seed_module
from app.db import showcase
from app.db.fixtures import DEMO_USERS
from app.db.schema import (
    comments,
    evaluation_photos,
    evaluations,
    metadata,
    photos,
    reviews,
    user_follows,
    users,
)
from app.services.auth import HANDLE_PATTERN


class FixtureStorage:
    def __init__(self):
        self.stored: list[str] = []

    def store(self, *, media_id, stream, content_type, extension):
        assert content_type == "image/webp"
        assert stream.read(4) == b"RIFF"
        key = f"test/photos/{media_id}.{extension}"
        self.stored.append(key)
        return key

    def delete(self, storage_key):
        pass


@pytest.fixture
def engine(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    metadata.create_all(engine)
    monkeypatch.setattr(seed_module, "engine", engine)
    monkeypatch.setattr(seed_module, "get_media_storage", lambda: FixtureStorage())
    monkeypatch.setattr(seed_module.settings, "seed_demo_data", True)
    return engine


def count(connection, table):
    return connection.scalar(select(func.count()).select_from(table))


def test_showcase_is_off_by_default_so_the_demo_data_stays_as_the_tests_expect(engine):
    seed_module.seed()

    with engine.connect() as connection:
        assert count(connection, users) == len(DEMO_USERS)


def test_showcase_adds_its_community_once(engine, monkeypatch):
    monkeypatch.setattr(seed_module.settings, "seed_showcase_data", True)

    assert seed_module.seed() is True
    assert seed_module.seed() is False

    with engine.connect() as connection:
        assert count(connection, users) == len(DEMO_USERS) + len(showcase.PEOPLE)
        assert count(connection, reviews) >= len(showcase.REVIEWS)
        assert count(connection, comments) >= len(showcase.COMMENTS)
        followers_of_demo = connection.scalar(
            select(func.count())
            .select_from(user_follows)
            .where(user_follows.c.followed_id == DEMO_USERS[0].id)
        )
        assert followers_of_demo > 0


def test_showcase_data_follows_the_rules_of_the_backend():
    """What the API would reject must not be seeded either."""
    photos_by_id = {photo.id: photo for photo in showcase.PHOTOS}
    for person in showcase.PEOPLE:
        assert HANDLE_PATTERN.fullmatch(person.handle)
    for asset in {photo.asset for photo in showcase.PHOTOS}:
        assert (showcase.ASSET_DIRECTORY / asset).is_file()
    for review in showcase.REVIEWS:
        photo = photos_by_id[review.photo]
        assert photo.kind == "dish"
        assert not (review.visibility == "public" and photo.visibility == "private")
    for evaluation in showcase.EVALUATIONS:
        assert all(1 <= rating <= 5 for rating in evaluation.ratings)
        for photo_id in evaluation.photos:
            photo = photos_by_id[photo_id]
            assert photo.author == evaluation.author
            assert photo.restaurant == evaluation.restaurant
            assert photo.kind != "dish"
    pairs = [(evaluation.author, evaluation.restaurant) for evaluation in showcase.EVALUATIONS]
    assert len(pairs) == len(set(pairs))
    comments_by_id = {comment.id: comment for comment in showcase.COMMENTS}
    for comment in showcase.COMMENTS:
        assert photos_by_id[comment.photo].visibility == "public"
        if comment.parent:
            parent = comments_by_id[comment.parent]
            assert parent.parent is None and parent.photo == comment.photo
            assert comment.ago < parent.ago


def test_showcase_times_are_relative_to_the_seed(engine, monkeypatch):
    monkeypatch.setattr(seed_module.settings, "seed_showcase_data", True)
    seed_module.seed()

    with engine.connect() as connection:
        newest = connection.scalar(select(func.max(photos.c.created_at)))
        evaluation_photo_count = count(connection, evaluation_photos)
        evaluation_count = count(connection, evaluations)
    if newest.tzinfo is None:
        newest = newest.replace(tzinfo=UTC)
    assert (datetime.now(UTC) - newest).total_seconds() < 3600
    assert evaluation_photo_count > 0 and evaluation_count > 0
