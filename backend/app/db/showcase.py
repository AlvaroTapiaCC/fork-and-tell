"""Showcase data of the group: a believable community on top of the course seed.

It is separate from `fixtures.py`, whose exact contents the backend tests
assert, and only runs with SEED_SHOWCASE_DATA (and SEED_DEMO_DATA, since it
builds on the demo users and restaurants). Times are relative to when the
seed runs, so the feed reads "hace 3 horas" instead of a fixed past date.

The photographs come from Wikimedia Commons; see assets/showcase/CREDITS.md.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID

from sqlalchemy import insert, or_, select
from sqlalchemy.engine import Connection

from app.core.security import hash_password
from app.db.fixtures import DEMO_USERS, RESTAURANTS
from app.db.schema import (
    comments,
    evaluation_photos,
    evaluation_ratings,
    evaluations,
    photos,
    restaurant_follows,
    reviews,
    user_follows,
    users,
    visits,
)
from app.media.storage import MediaStorage
from app.services.restaurants import normalize_restaurant_search_text

ASSET_DIRECTORY = Path(__file__).parent / "assets" / "showcase"
PASSWORD = "demo-password"


def _id(kind: int, number: int) -> UUID:
    """Stable identifiers in a band of their own: a0…, a1…, one per table."""
    return UUID(f"a{kind}000000-0000-4000-8000-{number:012d}")


@dataclass(frozen=True)
class Person:
    id: UUID
    email: str
    handle: str
    name: str
    nationality: str


@dataclass(frozen=True)
class Photo:
    id: UUID
    author: UUID
    restaurant: UUID
    asset: str
    kind: str
    dish: str | None
    caption: str | None
    ago: timedelta
    visibility: str = "public"


@dataclass(frozen=True)
class Review:
    id: UUID
    photo: UUID
    rating: int
    text: str
    visibility: str = "public"


@dataclass(frozen=True)
class Visit:
    id: UUID
    author: UUID
    restaurant: UUID
    ago: timedelta
    visibility: str = "public"


@dataclass(frozen=True)
class Evaluation:
    id: UUID
    author: UUID
    restaurant: UUID
    ratings: tuple[int, int, int, int]
    comment: str
    ago: timedelta
    photos: tuple[UUID, ...] = ()
    visibility: str = "public"


@dataclass(frozen=True)
class Comment:
    id: UUID
    photo: UUID
    author: UUID
    text: str
    ago: timedelta
    parent: UUID | None = None


CRITERIA = ("comida", "servicio", "ambiente", "precio-calidad")


def minutes(value: int) -> timedelta:
    return timedelta(minutes=value)


def hours(value: float) -> timedelta:
    return timedelta(hours=value)


def days(value: float) -> timedelta:
    return timedelta(days=value)


# --- People ------------------------------------------------------------------

DEMO, DEMO2 = DEMO_USERS[0].id, DEMO_USERS[1].id

CATA = _id(0, 1)
TOMAS = _id(0, 2)
VALE = _id(0, 3)
MATI = _id(0, 4)
SOFI = _id(0, 5)
DIEGO = _id(0, 6)

PEOPLE = (
    Person(CATA, "catalina@forkandtell.cl", "cata_come", "Catalina Rojas", "CL"),
    Person(TOMAS, "tomas@forkandtell.cl", "tomas_en_ruta", "Tomás Herrera", "AR"),
    Person(VALE, "valentina@forkandtell.cl", "vale_sabores", "Valentina Quispe", "PE"),
    Person(MATI, "matias@forkandtell.cl", "mati_cafe", "Matías Soto", "CL"),
    Person(SOFI, "sofia@forkandtell.cl", "sofi_veggie", "Sofía Martínez", "MX"),
    Person(DIEGO, "diego@forkandtell.cl", "diego_ramen", "Diego Fuentes", "CL"),
)

# --- Restaurants of the course seed ------------------------------------------

(
    COCINA_DEL_BARRIO,
    PUERTO_LIMA,
    TRATTORIA,
    SAKURA,
    ESPECIAS,
    VERDE_URBANO,
    TAZA_CENTRAL,
    PAN_Y_PUNTO,
    MESA_CORDILLERA,
    PICCOLA,
    CAFE_NIELOL,
    COCINA_ANDINA,
    ANCLA_Y_SAL,
    MUELLE_DOCE,
    TERRAZA_MARINA,
    OLA_BRAVA,
) = (restaurant.id for restaurant in RESTAURANTS)

# --- Follows -----------------------------------------------------------------

# The demo accounts follow several people and are followed back, so their
# profiles show followers and their feeds mix authors and restaurants.
USER_FOLLOWS = (
    (DEMO, CATA),
    (DEMO, TOMAS),
    (DEMO, VALE),
    (DEMO, MATI),
    (DEMO2, CATA),
    (DEMO2, SOFI),
    (DEMO2, DIEGO),
    (DEMO2, DEMO),
    (CATA, DEMO),
    (TOMAS, DEMO),
    (VALE, DEMO),
    (SOFI, DEMO),
    (CATA, DEMO2),
    (MATI, DEMO2),
    (CATA, VALE),
    (VALE, CATA),
    (MATI, CATA),
    (SOFI, CATA),
    (DIEGO, TOMAS),
    (TOMAS, DIEGO),
)
RESTAURANT_FOLLOWS = (
    (DEMO, SAKURA),
    (DEMO, TAZA_CENTRAL),
    (DEMO2, TRATTORIA),
    (CATA, COCINA_DEL_BARRIO),
    (CATA, PUERTO_LIMA),
)

# --- Photographs, reviews, visits, evaluations, comments ---------------------

PHOTOS = (
    Photo(
        _id(1, 1),
        MATI,
        TAZA_CENTRAL,
        "latte.webp",
        "dish",
        "Latte de avellana",
        "El arte latte de siempre.",
        minutes(35),
    ),
    Photo(
        _id(1, 2),
        CATA,
        PUERTO_LIMA,
        "ceviche.webp",
        "dish",
        "Ceviche mixto",
        "Con choclo y camote, como debe ser.",
        hours(4),
    ),
    Photo(
        _id(1, 3),
        MATI,
        TAZA_CENTRAL,
        "barra-cafe.webp",
        "venue",
        None,
        "La barra, a las 9 ya está llena.",
        hours(5),
    ),
    Photo(_id(1, 4), DIEGO, SAKURA, "sushi.webp", "dish", "Selección de nigiri", None, hours(6)),
    Photo(
        _id(1, 5),
        SOFI,
        VERDE_URBANO,
        "ensalada-vegana.webp",
        "dish",
        "Buddha bowl",
        "Edamame, repollo morado y hummus.",
        hours(9),
    ),
    Photo(
        _id(1, 6), VALE, COCINA_ANDINA, "lomo-saltado.webp", "dish", "Lomo saltado", None, days(1)
    ),
    Photo(
        _id(1, 7),
        VALE,
        PUERTO_LIMA,
        "pizarra-peruana.webp",
        "menu",
        None,
        "La pizarra del día.",
        days(1.1),
    ),
    Photo(
        _id(1, 8),
        DEMO2,
        SAKURA,
        "sushi-mixto.webp",
        "dish",
        "Tabla mixta",
        "Para compartir entre dos.",
        days(1.3),
    ),
    Photo(
        _id(1, 9),
        TOMAS,
        MUELLE_DOCE,
        "chacarero.webp",
        "dish",
        "Chacarero",
        "Porotos verdes bien crujientes.",
        days(2),
    ),
    Photo(
        _id(1, 10),
        TOMAS,
        ANCLA_Y_SAL,
        "empanadas.webp",
        "dish",
        "Empanadas de pino",
        None,
        days(2.1),
    ),
    Photo(
        _id(1, 11),
        DIEGO,
        OLA_BRAVA,
        "ramen.webp",
        "dish",
        "Ramen de cerdo",
        "Caldo de 12 horas, se nota.",
        days(2.2),
    ),
    Photo(
        _id(1, 12),
        CATA,
        COCINA_DEL_BARRIO,
        "salon.webp",
        "venue",
        None,
        "El salón de atrás, ideal para grupos.",
        days(2.4),
    ),
    Photo(
        _id(1, 13),
        DEMO,
        MESA_CORDILLERA,
        "ceviche.webp",
        "dish",
        "Ceviche de reineta",
        None,
        days(3),
    ),
    Photo(
        _id(1, 14),
        CATA,
        TRATTORIA,
        "pasta.webp",
        "dish",
        "Rigatoni carbonara",
        "Sin crema, como corresponde.",
        days(3.2),
    ),
    Photo(
        _id(1, 15),
        CATA,
        TRATTORIA,
        "pizarra.webp",
        "menu",
        None,
        "Sugerencias de la semana.",
        days(3.3),
    ),
    Photo(
        _id(1, 16),
        TOMAS,
        TERRAZA_MARINA,
        "terraza.webp",
        "venue",
        None,
        "La terraza de noche.",
        days(3.5),
    ),
    Photo(_id(1, 17), SOFI, ESPECIAS, "curry.webp", "dish", "Curry de garbanzos", None, days(4)),
    Photo(_id(1, 18), MATI, CAFE_NIELOL, "capuccino.webp", "dish", "Capuccino", None, days(5)),
    Photo(_id(1, 19), MATI, CAFE_NIELOL, "cafe-pizarra.webp", "venue", None, None, days(5.1)),
    Photo(
        _id(1, 20),
        CATA,
        MESA_CORDILLERA,
        "salon-vista.webp",
        "venue",
        None,
        "Mesa con vista a la cordillera.",
        days(6),
    ),
    Photo(_id(1, 21), CATA, PICCOLA, "pizza.webp", "dish", "Pizza margherita", None, days(8)),
    Photo(
        _id(1, 22), TOMAS, PAN_Y_PUNTO, "completo.webp", "dish", "Completo italiano", None, days(10)
    ),
    # Private: only its author sees it, in their own profile.
    Photo(
        _id(1, 23),
        VALE,
        PUERTO_LIMA,
        "ceviche.webp",
        "dish",
        "Ceviche clásico",
        None,
        hours(12),
        "private",
    ),
)

REVIEWS = (
    Review(
        _id(2, 1), _id(1, 1), 5, "El mejor latte del centro. La leche de avena no le quita cuerpo."
    ),
    Review(
        _id(2, 2),
        _id(1, 2),
        5,
        "Leche de tigre perfecta, pescado fresquísimo. Volvería solo por esto.",
    ),
    Review(_id(2, 3), _id(1, 4), 5, "Arroz a temperatura justa y el salmón se derrite."),
    Review(_id(2, 4), _id(1, 5), 5, "Fresco, abundante y sin culpa. El hummus es casero."),
    Review(_id(2, 5), _id(1, 6), 4, "Muy sabroso; las papas podrían estar más crujientes."),
    Review(_id(2, 6), _id(1, 8), 4, "Buena variedad, aunque el wasabi era de tubo."),
    Review(_id(2, 7), _id(1, 9), 4, "Pan amasado y carne jugosa. Pide ají aparte."),
    Review(_id(2, 8), _id(1, 13), 4, "Bien ácido y con harto cilantro."),
    Review(_id(2, 9), _id(1, 14), 4, "Pasta al dente y guanciale de verdad."),
    Review(_id(2, 10), _id(1, 17), 4, "Picante medio, perfecto. Pide pan naan."),
    Review(
        _id(2, 11), _id(1, 21), 3, "La salsa rica, pero la masa algo gruesa para ser napolitana."
    ),
    Review(_id(2, 12), _id(1, 22), 5, "Clásico bien hecho: palta generosa y pan tostado."),
    Review(_id(2, 13), _id(1, 23), 3, "Me faltó limón. Lo dejo como nota personal.", "private"),
)

VISITS = (
    Visit(_id(3, 1), MATI, TAZA_CENTRAL, minutes(40)),
    Visit(_id(3, 2), CATA, PUERTO_LIMA, hours(4.2)),
    Visit(_id(3, 3), DIEGO, SAKURA, hours(6.3)),
    Visit(_id(3, 4), SOFI, VERDE_URBANO, hours(9.5)),
    Visit(_id(3, 5), VALE, PUERTO_LIMA, hours(12.5), "private"),
    Visit(_id(3, 6), VALE, COCINA_ANDINA, days(1)),
    Visit(_id(3, 7), TOMAS, MUELLE_DOCE, days(2)),
    Visit(_id(3, 8), TOMAS, ANCLA_Y_SAL, days(2.1)),
    Visit(_id(3, 9), DIEGO, OLA_BRAVA, days(2.2)),
    Visit(_id(3, 10), CATA, COCINA_DEL_BARRIO, days(2.5)),
    Visit(_id(3, 11), DEMO, SAKURA, days(3.1)),
    Visit(_id(3, 12), TOMAS, TERRAZA_MARINA, days(3.6)),
    Visit(_id(3, 13), SOFI, ESPECIAS, days(4.1)),
    Visit(_id(3, 14), MATI, CAFE_NIELOL, days(5.2)),
    Visit(_id(3, 15), CATA, SAKURA, days(12)),
)

# One evaluation per person and restaurant, as the backend allows; their
# photos are the author's own menu or venue photos of that restaurant.
EVALUATIONS = (
    Evaluation(
        _id(4, 1),
        MATI,
        TAZA_CENTRAL,
        (4, 5, 4, 4),
        "Rápidos aunque esté lleno. Buen lugar para trabajar.",
        hours(5.2),
        (_id(1, 3),),
    ),
    Evaluation(
        _id(4, 2), DIEGO, SAKURA, (5, 4, 4, 3), "Calidad de sobra; un poco caro.", hours(6.5)
    ),
    Evaluation(
        _id(4, 3),
        SOFI,
        VERDE_URBANO,
        (5, 5, 4, 4),
        "Opciones veganas de verdad, no solo ensaladas.",
        hours(10),
    ),
    Evaluation(
        _id(4, 4),
        VALE,
        PUERTO_LIMA,
        (5, 4, 4, 5),
        "Lo más cercano a Lima que he probado en Santiago.",
        days(1.2),
        (_id(1, 7),),
    ),
    Evaluation(
        _id(4, 5),
        CATA,
        COCINA_DEL_BARRIO,
        (5, 4, 5, 4),
        "Cocina de casa, atención cálida.",
        days(2.6),
        (_id(1, 12),),
    ),
    Evaluation(
        _id(4, 6),
        DEMO2,
        TRATTORIA,
        (4, 4, 3, 4),
        "Pastas buenas; el local es un poco ruidoso.",
        days(2.8),
    ),
    Evaluation(
        _id(4, 7),
        TOMAS,
        TERRAZA_MARINA,
        (4, 3, 5, 3),
        "La vista lo vale; el servicio, no tanto.",
        days(3.7),
        (_id(1, 16),),
    ),
    Evaluation(_id(4, 8), CATA, PICCOLA, (3, 4, 4, 3), "Correcta, sin sorpresas.", days(8.2)),
    Evaluation(
        _id(4, 9),
        SOFI,
        ESPECIAS,
        (3, 3, 4, 3),
        "Notas para mí: pedir menos picante.",
        days(4.2),
        visibility="private",
    ),
)

COMMENTS = (
    Comment(_id(5, 1), _id(1, 2), VALE, "¿La leche de tigre la sirven aparte?", hours(3.5)),
    Comment(_id(5, 2), _id(1, 2), CATA, "Sí, en un vasito. Pídela.", hours(3.2), parent=_id(5, 1)),
    Comment(_id(5, 3), _id(1, 2), DEMO, "Me lo anoto para el viernes.", hours(2)),
    Comment(_id(5, 4), _id(1, 1), CATA, "¿Tienen leche vegetal?", minutes(20)),
    Comment(_id(5, 5), _id(1, 1), MATI, "De avena y de almendra.", minutes(10), parent=_id(5, 4)),
    Comment(_id(5, 6), _id(1, 4), DEMO2, "¿Cuánto esperaste por mesa?", hours(5)),
    Comment(
        _id(5, 7), _id(1, 4), DIEGO, "Unos 15 minutos, un viernes.", hours(4.5), parent=_id(5, 6)
    ),
    Comment(_id(5, 8), _id(1, 5), CATA, "Se ve fresquísima.", hours(8)),
    Comment(
        _id(5, 9), _id(1, 13), CATA, "¡Buena elección! El de ahí es de los mejores.", days(2.9)
    ),
    Comment(_id(5, 10), _id(1, 11), TOMAS, "Tengo que ir la próxima vez que vaya a Viña.", days(2)),
)


# --- Seeding -----------------------------------------------------------------


def _missing(connection: Connection, table, ids) -> set[UUID]:
    existing = set(connection.scalars(select(table.c.id).where(table.c.id.in_(list(ids)))))
    return set(ids) - existing


def seed_showcase(
    connection: Connection,
    storage: MediaStorage,
    stored_keys: list[str],
    user_ids: dict[UUID, UUID],
    restaurant_ids: dict[UUID, UUID],
    now: datetime | None = None,
) -> bool:
    """Insert the showcase rows that are missing; never update existing ones.

    `user_ids` and `restaurant_ids` map the course fixtures to their persisted
    rows, as the course seed resolved them.
    """
    now = now or datetime.now(UTC)
    changed = False

    existing_people = {
        row.email: row.id
        for row in connection.execute(
            select(users.c.id, users.c.email).where(
                or_(
                    users.c.id.in_([person.id for person in PEOPLE]),
                    users.c.email.in_([person.email for person in PEOPLE]),
                )
            )
        )
    }
    people_ids = dict(user_ids)
    for person in PEOPLE:
        if person.email in existing_people:
            people_ids[person.id] = existing_people[person.email]
            continue
        connection.execute(
            insert(users).values(
                id=person.id,
                email=person.email,
                handle=person.handle,
                name=person.name,
                nationality=person.nationality,
                password_hash=hash_password(PASSWORD),
            )
        )
        people_ids[person.id] = person.id
        changed = True

    def user(fixture_id: UUID) -> UUID:
        return people_ids[fixture_id]

    def restaurant(fixture_id: UUID) -> UUID:
        return restaurant_ids[fixture_id]

    existing_follows = set(
        connection.execute(select(user_follows.c.follower_id, user_follows.c.followed_id))
    )
    for follower, followed in USER_FOLLOWS:
        pair = (user(follower), user(followed))
        if pair not in existing_follows:
            connection.execute(
                insert(user_follows).values(follower_id=pair[0], followed_id=pair[1])
            )
            changed = True
    existing_restaurant_follows = set(
        connection.execute(select(restaurant_follows.c.user_id, restaurant_follows.c.restaurant_id))
    )
    for follower, followed in RESTAURANT_FOLLOWS:
        pair = (user(follower), restaurant(followed))
        if pair not in existing_restaurant_follows:
            connection.execute(
                insert(restaurant_follows).values(user_id=pair[0], restaurant_id=pair[1])
            )
            changed = True

    photo_times = {photo.id: now - photo.ago for photo in PHOTOS}
    missing_photos = _missing(connection, photos, photo_times)
    for photo in PHOTOS:
        if photo.id not in missing_photos:
            continue
        asset_path = ASSET_DIRECTORY / photo.asset
        with asset_path.open("rb") as stream:
            storage_key = storage.store(
                media_id=photo.id, stream=stream, content_type="image/webp", extension="webp"
            )
        stored_keys.append(storage_key)
        connection.execute(
            insert(photos).values(
                id=photo.id,
                author_id=user(photo.author),
                restaurant_id=restaurant(photo.restaurant),
                storage_key=storage_key,
                content_type="image/webp",
                size_bytes=asset_path.stat().st_size,
                visibility=photo.visibility,
                kind=photo.kind,
                dish_name=photo.dish,
                search_dish_name=normalize_restaurant_search_text(photo.dish)
                if photo.dish
                else None,
                caption=photo.caption,
                created_at=photo_times[photo.id],
            )
        )
        changed = True

    photos_by_id = {photo.id: photo for photo in PHOTOS}
    for review in REVIEWS:
        if not _missing(connection, reviews, [review.id]):
            continue
        photo = photos_by_id[review.photo]
        # Written a few minutes after the photograph it is about.
        written_at = photo_times[photo.id] + minutes(3)
        connection.execute(
            insert(reviews).values(
                id=review.id,
                photo_id=photo.id,
                author_id=user(photo.author),
                restaurant_id=restaurant(photo.restaurant),
                rating=review.rating,
                text=review.text,
                visibility=review.visibility,
                created_at=written_at,
                updated_at=written_at,
            )
        )
        changed = True

    missing_visits = _missing(connection, visits, [visit.id for visit in VISITS])
    for visit in VISITS:
        if visit.id not in missing_visits:
            continue
        connection.execute(
            insert(visits).values(
                id=visit.id,
                author_id=user(visit.author),
                restaurant_id=restaurant(visit.restaurant),
                occurred_at=now - visit.ago,
                visibility=visit.visibility,
                created_at=now - visit.ago,
            )
        )
        changed = True

    missing_evaluations = _missing(
        connection, evaluations, [evaluation.id for evaluation in EVALUATIONS]
    )
    for evaluation in EVALUATIONS:
        if evaluation.id not in missing_evaluations:
            continue
        connection.execute(
            insert(evaluations).values(
                id=evaluation.id,
                author_id=user(evaluation.author),
                restaurant_id=restaurant(evaluation.restaurant),
                comment=evaluation.comment,
                visibility=evaluation.visibility,
                created_at=now - evaluation.ago,
            )
        )
        connection.execute(
            insert(evaluation_ratings),
            [
                {"evaluation_id": evaluation.id, "criterion": criterion, "rating": rating}
                for criterion, rating in zip(CRITERIA, evaluation.ratings, strict=True)
            ],
        )
        if evaluation.photos:
            connection.execute(
                insert(evaluation_photos),
                [
                    {"evaluation_id": evaluation.id, "photo_id": photo_id}
                    for photo_id in evaluation.photos
                ],
            )
        changed = True

    missing_comments = _missing(connection, comments, [comment.id for comment in COMMENTS])
    for comment in COMMENTS:
        if comment.id not in missing_comments:
            continue
        connection.execute(
            insert(comments).values(
                id=comment.id,
                photo_id=comment.photo,
                author_id=user(comment.author),
                parent_id=comment.parent,
                text=comment.text,
                created_at=now - comment.ago,
            )
        )
        changed = True

    return changed
