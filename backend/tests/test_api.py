import os
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

database_path = Path(tempfile.gettempdir()) / f"cinego-test-{uuid.uuid4().hex}.db"
os.environ["DATABASE_URL"] = f"sqlite:///{database_path.as_posix()}"
os.environ["JWT_SECRET"] = "test-jwt-secret-at-least-32-characters"
os.environ["QR_SIGNING_SECRET"] = "test-qr-signing-secret-at-least-32"
os.environ["ENVIRONMENT"] = "test"
os.environ["CORS_ORIGINS"] = "http://localhost:3000"

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import DateTime, event
from sqlalchemy.exc import SQLAlchemyError

from app.config import Settings
from app.db import Base, SessionLocal, engine
from app.main import app
from app.models import Cinema, FoodItem, Hall, Movie, Order, OrderItem, Payment, Seat, SeatHold, Showtime, Ticket, User, Voucher
from app.schemas import OrderItemOut, RegisterRequest
from app.security import hash_password, sign_ticket, verify_password, verify_ticket_token


@event.listens_for(Base, "load", propagate=True)
def _sqlite_datetime_timezone_utc(target, context):
    for col in target.__table__.columns:
        if isinstance(col.type, DateTime) and getattr(target, col.name, None) is not None:
            val = getattr(target, col.name)
            if isinstance(val, datetime) and val.tzinfo is None:
                setattr(target, col.name, val.replace(tzinfo=timezone.utc))


@pytest.fixture(scope="module", autouse=True)
def create_test_schema():
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)
    engine.dispose()
    try:
        database_path.unlink()
    except FileNotFoundError:
        pass


def test_liveness_and_readiness() -> None:
    with TestClient(app) as client:
        assert client.get("/health/live").json() == {"status": "alive"}
        assert client.get("/health/ready").json() == {"status": "ready"}


def test_settings_env_file_is_resolved_from_backend_directory() -> None:
    env_file = Path(Settings.model_config["env_file"])
    assert env_file == Path(__file__).resolve().parents[1] / ".env"


def test_readiness_returns_503_when_database_is_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    class FailingSession:
        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def execute(self, *_args, **_kwargs):
            raise SQLAlchemyError("database unavailable")

    monkeypatch.setattr("app.main.SessionLocal", lambda: FailingSession())
    with TestClient(app) as client:
        response = client.get("/health/ready")
    assert response.status_code == 503
    assert response.json()["status"] == "unavailable"


def test_admin_endpoint_requires_authentication() -> None:
    with TestClient(app) as client:
        response = client.get("/api/v1/admin/dashboard")
    assert response.status_code == 401


def test_customer_registration_login_and_logout() -> None:
    with TestClient(app) as client:
        registered = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Test Customer",
                "email": "customer@example.com",
                "phone": "+84123456789",
                "password": "StrongPassword123",
                "password_confirmation": "StrongPassword123",
            },
        )
        assert registered.status_code == 201
        assert "password_hash" not in registered.json()

        login = client.post(
            "/api/v1/auth/login",
            json={"email": "CUSTOMER@example.com", "password": "StrongPassword123"},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        assert client.get("/api/v1/auth/me", headers=headers).json()["role"] == "customer"
        assert client.get("/api/v1/admin/users", headers=headers).status_code == 403
        assert client.post("/api/v1/auth/logout", headers=headers).status_code == 204
        assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_admin_access_is_role_gated() -> None:
    with engine.begin() as connection:
        connection.execute(
            User.__table__.insert().values(
                full_name="Test Admin",
                email="admin@example.com",
                password_hash=hash_password("AdminPassword123"),
                role="admin",
                status="active",
            )
        )
    with TestClient(app) as client:
        login = client.post(
            "/api/v1/auth/login",
            json={"email": "admin@example.com", "password": "AdminPassword123"},
        )
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        assert client.get("/api/v1/admin/users", headers=headers).status_code == 200
        dashboard = client.get("/api/v1/admin/dashboard", headers=headers)
        assert dashboard.status_code == 200
        assert dashboard.json()["paid_orders"] == 0


def test_registration_requires_matching_strong_password() -> None:
    try:
        RegisterRequest(
            full_name="CineGo User",
            email="user@example.com",
            password="Password123",
            password_confirmation="Different123",
        )
    except ValidationError:
        return
    raise AssertionError("mismatched passwords must fail validation")


def test_passwords_are_hashed_and_qr_tokens_are_signed() -> None:
    password = "correct-horse-battery-staple"
    encoded = hash_password(password)
    assert encoded != password
    assert verify_password(password, encoded)
    assert not verify_password("incorrect-password", encoded)

    ticket_id = uuid.uuid4()
    token = sign_ticket(ticket_id)
    assert verify_ticket_token(token) == ticket_id
    assert verify_ticket_token(token[:-1] + ("0" if token[-1] != "0" else "1")) is None


def test_production_configuration_rejects_wildcard_cors() -> None:
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            environment="production",
            database_url="postgresql+psycopg://user:pass@localhost/db",
            jwt_secret="test-jwt-secret-at-least-32-characters",
            qr_signing_secret="test-qr-signing-secret-at-least-32",
            cors_origins=["*"],
        )


def test_order_item_out_from_orm_attributes() -> None:
    item_id = uuid.uuid4()
    ref_id = uuid.uuid4()
    order_id = uuid.uuid4()
    orm_item = OrderItem(
        id=item_id,
        order_id=order_id,
        item_type="food",
        ref_id=ref_id,
        quantity=3,
        unit_price=Decimal("45000"),
        amount=Decimal("135000"),
    )
    validated = OrderItemOut.model_validate(orm_item)
    assert validated.id == item_id
    assert validated.item_type == "food"
    assert validated.ref_id == ref_id
    assert validated.quantity == 3
    assert validated.unit_price == Decimal("45000")
    assert validated.amount == Decimal("135000")


def test_create_order_with_food_items_and_get_orders() -> None:
    customer_email = f"order-food-{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongPassword123"
    with TestClient(app) as client:
        register_res = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Food Customer",
                "email": customer_email,
                "phone": "+84987654321",
                "password": password,
                "password_confirmation": password,
            },
        )
        assert register_res.status_code == 201
        customer_id = uuid.UUID(register_res.json()["id"])

        login_res = client.post(
            "/api/v1/auth/login",
            json={"email": customer_email, "password": password},
        )
        assert login_res.status_code == 200
        auth_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        now = datetime.now(timezone.utc)
        with SessionLocal() as db:
            movie = Movie(
                title=f"Movie {uuid.uuid4().hex[:6]}",
                duration_minutes=120,
                status="now_showing",
            )
            cinema = Cinema(name=f"Cinema {uuid.uuid4().hex[:6]}", address="123 Cinema Way", status="active")
            db.add_all([movie, cinema])
            db.flush()

            hall = Hall(
                cinema_id=cinema.id,
                name="Hall A",
                hall_type="standard",
                rows_count=5,
                columns_count=5,
                status="active",
            )
            db.add(hall)
            db.flush()

            seat = Seat(
                hall_id=hall.id,
                row_label="B",
                seat_number=3,
                seat_type="standard",
                price_modifier=Decimal("0"),
                status="active",
            )
            food1 = FoodItem(
                name="Bắp rang bơ phô mai",
                category="Bắp",
                price=Decimal("65000"),
                stock=50,
                status="active",
            )
            food2 = FoodItem(
                name="Coca-Cola L",
                category="Nước",
                price=Decimal("35000"),
                stock=50,
                status="active",
            )
            db.add_all([seat, food1, food2])
            db.flush()

            showtime = Showtime(
                movie_id=movie.id,
                hall_id=hall.id,
                start_at=now + timedelta(days=1),
                end_at=now + timedelta(days=1, hours=2),
                base_price=Decimal("80000"),
                status="scheduled",
            )
            db.add(showtime)
            db.flush()

            hold = SeatHold(
                showtime_id=showtime.id,
                seat_id=seat.id,
                user_id=customer_id,
                expires_at=now + timedelta(minutes=10),
            )
            db.add(hold)
            db.commit()

            showtime_id = str(showtime.id)
            seat_id = str(seat.id)
            food1_id = str(food1.id)
            food2_id = str(food2.id)

        # POST /orders with food_items -> 201 Created and items contains the food items
        order_payload = {
            "showtime_id": showtime_id,
            "seat_ids": [seat_id],
            "food_items": [
                {"food_item_id": food1_id, "quantity": 2},
                {"food_item_id": food2_id, "quantity": 1},
            ],
        }
        create_res = client.post("/api/v1/orders", json=order_payload, headers=auth_headers)
        assert create_res.status_code == 201, create_res.text
        order_data = create_res.json()

        assert order_data["showtime_id"] == showtime_id
        assert order_data["seat_ids"] == [seat_id]
        assert len(order_data["items"]) == 2

        items_by_ref = {item["ref_id"]: item for item in order_data["items"]}
        assert food1_id in items_by_ref
        assert items_by_ref[food1_id]["item_type"] == "food"
        assert items_by_ref[food1_id]["quantity"] == 2
        assert Decimal(str(items_by_ref[food1_id]["unit_price"])) == Decimal("65000")
        assert Decimal(str(items_by_ref[food1_id]["amount"])) == Decimal("130000")

        assert food2_id in items_by_ref
        assert items_by_ref[food2_id]["item_type"] == "food"
        assert items_by_ref[food2_id]["quantity"] == 1
        assert Decimal(str(items_by_ref[food2_id]["unit_price"])) == Decimal("35000")
        assert Decimal(str(items_by_ref[food2_id]["amount"])) == Decimal("35000")

        # Subtotal & Total = 80000 (seat) + 130000 (food1) + 35000 (food2) = 245000
        assert Decimal(str(order_data["subtotal"])) == Decimal("245000")
        assert Decimal(str(order_data["total"])) == Decimal("245000")

        # GET /orders -> 200 OK and items contains the food items
        list_res = client.get("/api/v1/orders", headers=auth_headers)
        assert list_res.status_code == 200
        orders_list = list_res.json()
        assert len(orders_list) >= 1
        matched_order = next((o for o in orders_list if o["id"] == order_data["id"]), None)
        assert matched_order is not None
        assert len(matched_order["items"]) == 2
        list_items_by_ref = {item["ref_id"]: item for item in matched_order["items"]}
        assert food1_id in list_items_by_ref
        assert list_items_by_ref[food1_id]["quantity"] == 2
        assert food2_id in list_items_by_ref
        assert list_items_by_ref[food2_id]["quantity"] == 1


def test_tickets_endpoints_include_poster_url() -> None:
    customer_email = f"ticket-poster-{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongPassword123"
    with TestClient(app) as client:
        register_res = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Poster Customer",
                "email": customer_email,
                "phone": "+84911223344",
                "password": password,
                "password_confirmation": password,
            },
        )
        assert register_res.status_code == 201
        customer_id = uuid.UUID(register_res.json()["id"])

        login_res = client.post(
            "/api/v1/auth/login",
            json={"email": customer_email, "password": password},
        )
        assert login_res.status_code == 200
        auth_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        now = datetime.now(timezone.utc)
        sample_poster = "https://image.tmdb.org/t/p/w500/sample-poster.jpg"
        with SessionLocal() as db:
            movie = Movie(
                title=f"Movie With Poster {uuid.uuid4().hex[:6]}",
                duration_minutes=120,
                status="now_showing",
                poster_url=sample_poster,
            )
            cinema = Cinema(name=f"Cinema {uuid.uuid4().hex[:6]}", address="456 Movie Blvd", status="active")
            db.add_all([movie, cinema])
            db.flush()

            hall = Hall(
                cinema_id=cinema.id,
                name="Hall 1",
                hall_type="standard",
                rows_count=5,
                columns_count=5,
                status="active",
            )
            db.add(hall)
            db.flush()

            seat = Seat(
                hall_id=hall.id,
                row_label="C",
                seat_number=7,
                seat_type="standard",
                price_modifier=Decimal("0"),
                status="sold",
            )
            db.add(seat)
            db.flush()

            showtime = Showtime(
                movie_id=movie.id,
                hall_id=hall.id,
                start_at=now + timedelta(days=2),
                end_at=now + timedelta(days=2, hours=2),
                base_price=Decimal("90000"),
                status="scheduled",
            )
            db.add(showtime)
            db.flush()

            order = Order(
                order_code=f"ORD-{uuid.uuid4().hex[:8].upper()}",
                user_id=customer_id,
                showtime_id=showtime.id,
                subtotal=Decimal("90000"),
                discount=Decimal("0"),
                total=Decimal("90000"),
                payment_status="paid",
                order_status="confirmed",
            )
            db.add(order)
            db.flush()

            ticket = Ticket(
                ticket_code=f"TK-{uuid.uuid4().hex[:8].upper()}",
                order_id=order.id,
                showtime_id=showtime.id,
                seat_id=seat.id,
                status="issued",
            )
            db.add(ticket)
            db.commit()

            ticket_code = ticket.ticket_code

        # Test list endpoint: GET /api/v1/tickets
        list_res = client.get("/api/v1/tickets", headers=auth_headers)
        assert list_res.status_code == 200
        tickets_data = list_res.json()
        assert len(tickets_data) == 1
        assert "poster_url" in tickets_data[0]
        assert tickets_data[0]["poster_url"] == sample_poster
        assert tickets_data[0]["ticket_code"] == ticket_code
        assert tickets_data[0]["seat_type"] == "standard"

        # Test detail endpoint: GET /api/v1/tickets/{ticket_code}
        detail_res = client.get(f"/api/v1/tickets/{ticket_code}", headers=auth_headers)
        assert detail_res.status_code == 200
        detail_data = detail_res.json()
        assert "poster_url" in detail_data
        assert detail_data["poster_url"] == sample_poster
        assert detail_data["ticket_code"] == ticket_code
        qr_token = detail_data["qr_token"]

        # Staff check-in: customers are refused
        assert client.post("/api/v1/staff/check-in", json={"qr_token": qr_token}, headers=auth_headers).status_code == 403

        staff_email = f"staff-{uuid.uuid4().hex[:8]}@example.com"
        with SessionLocal() as db:
            db.add(
                User(
                    full_name="Gate Staff",
                    email=staff_email,
                    password_hash=hash_password("StaffPassword123"),
                    role="staff",
                    status="active",
                )
            )
            db.commit()
        staff_login = client.post("/api/v1/auth/login", json={"email": staff_email, "password": "StaffPassword123"})
        staff_headers = {"Authorization": f"Bearer {staff_login.json()['access_token']}"}

        first = client.post("/api/v1/staff/check-in", json={"qr_token": qr_token}, headers=staff_headers)
        assert first.status_code == 200
        assert first.json()["result"] == "checked_in"
        assert first.json()["seat_label"] == "C7"
        assert first.json()["hall_name"] == "Hall 1"
        assert first.json()["cinema_name"] is not None

        # Typed ticket code (any case) finds the same ticket, which is now used
        again = client.post(
            "/api/v1/staff/check-in", json={"ticket_code": ticket_code.lower()}, headers=staff_headers
        )
        assert again.status_code == 200
        assert again.json()["result"] == "already_used"

        assert (
            client.post("/api/v1/staff/check-in", json={"ticket_code": "TK-NOPE1234"}, headers=staff_headers).status_code
            == 404
        )
        both = client.post(
            "/api/v1/staff/check-in", json={"qr_token": qr_token, "ticket_code": ticket_code}, headers=staff_headers
        )
        assert both.status_code == 422




def test_movie_list_supports_server_side_sort() -> None:
    tag = uuid.uuid4().hex[:8]
    with SessionLocal() as db:
        db.add_all(
            [
                Movie(title=f"{tag} Bravo", duration_minutes=150, status="now_showing"),
                Movie(title=f"{tag} Alpha", duration_minutes=90, status="now_showing"),
                Movie(title=f"{tag} Charlie", duration_minutes=120, status="now_showing"),
            ]
        )
        db.commit()

    def titles(sort: str | None) -> list[str]:
        params = {"q": tag, "page_size": 10}
        if sort:
            params["sort"] = sort
        response = client.get("/api/v1/movies", params=params)
        assert response.status_code == 200
        return [item["title"].removeprefix(f"{tag} ") for item in response.json()["items"]]

    with TestClient(app) as client:
        assert titles(None) == ["Alpha", "Bravo", "Charlie"]
        assert titles("-title") == ["Charlie", "Bravo", "Alpha"]
        assert titles("duration") == ["Alpha", "Charlie", "Bravo"]
        assert titles("-duration") == ["Bravo", "Charlie", "Alpha"]
        assert client.get("/api/v1/movies", params={"sort": "bogus"}).status_code == 422


def test_movie_out_includes_backdrop_release_date_and_score() -> None:
    tag = uuid.uuid4().hex[:8]
    with SessionLocal() as db:
        db.add(
            Movie(
                title=f"{tag} Hero",
                duration_minutes=120,
                status="coming_soon",
                backdrop_url="https://image.tmdb.org/t/p/w1280/b.jpg",
                release_date=datetime(2026, 10, 24).date(),
                vote_average=7.5,
            )
        )
        db.commit()

    with TestClient(app) as client:
        item = client.get("/api/v1/movies", params={"q": tag}).json()["items"][0]
    assert item["backdrop_url"] == "https://image.tmdb.org/t/p/w1280/b.jpg"
    assert item["release_date"] == "2026-10-24"
    assert item["vote_average"] == 7.5


def test_voucher_preview_returns_discount_or_422() -> None:
    email = f"voucher-{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongPassword123"
    code = f"PCT{uuid.uuid4().hex[:6].upper()}"
    with SessionLocal() as db:
        db.add(
            Voucher(
                code=code,
                voucher_type="percent",
                value=Decimal("10"),
                min_order=Decimal("100000"),
                max_discount=Decimal("30000"),
                status="active",
            )
        )
        db.commit()

    with TestClient(app) as client:
        assert client.post("/api/v1/vouchers/preview", json={"code": code, "subtotal": "200000"}).status_code == 401

        client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Voucher Customer",
                "email": email,
                "phone": "+84987650000",
                "password": password,
                "password_confirmation": password,
            },
        )
        token = client.post("/api/v1/auth/login", json={"email": email, "password": password}).json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        ok = client.post("/api/v1/vouchers/preview", json={"code": code.lower(), "subtotal": "200000"}, headers=headers)
        assert ok.status_code == 200
        assert ok.json()["code"] == code
        assert Decimal(ok.json()["discount"]) == Decimal("20000")

        capped = client.post("/api/v1/vouchers/preview", json={"code": code, "subtotal": "900000"}, headers=headers)
        assert Decimal(capped.json()["discount"]) == Decimal("30000")

        below_min = client.post("/api/v1/vouchers/preview", json={"code": code, "subtotal": "50000"}, headers=headers)
        assert below_min.status_code == 422

        unknown = client.post("/api/v1/vouchers/preview", json={"code": "NOPE", "subtotal": "200000"}, headers=headers)
        assert unknown.status_code == 422


def _admin_headers(client: TestClient) -> dict[str, str]:
    email = f"admin-{uuid.uuid4().hex[:8]}@example.com"
    with SessionLocal() as db:
        db.add(
            User(
                full_name="List Admin",
                email=email,
                password_hash=hash_password("AdminPassword123"),
                role="admin",
                status="active",
            )
        )
        db.commit()
    login = client.post("/api/v1/auth/login", json={"email": email, "password": "AdminPassword123"})
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_admin_lists_and_showtime_edit() -> None:
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        movie = Movie(title=f"Admin List Movie {uuid.uuid4().hex[:6]}", duration_minutes=100, status="inactive")
        cinema = Cinema(name=f"Admin Cinema {uuid.uuid4().hex[:6]}", address="1 Admin St", status="active")
        db.add_all([movie, cinema])
        db.flush()
        hall = Hall(cinema_id=cinema.id, name="Hall 9", hall_type="standard", rows_count=2, columns_count=2, status="active")
        db.add(hall)
        db.flush()
        seats = [
            Seat(hall_id=hall.id, row_label=r, seat_number=n, seat_type="standard", price_modifier=Decimal("0"), status="active")
            for r in "AB"
            for n in (1, 2)
        ]
        db.add_all(seats)
        first = Showtime(
            movie_id=movie.id,
            hall_id=hall.id,
            start_at=now + timedelta(days=3),
            end_at=now + timedelta(days=3, hours=2),
            base_price=Decimal("80000"),
            status="scheduled",
        )
        second = Showtime(
            movie_id=movie.id,
            hall_id=hall.id,
            start_at=now + timedelta(days=3, hours=3),
            end_at=now + timedelta(days=3, hours=5),
            base_price=Decimal("80000"),
            status="scheduled",
        )
        db.add_all([first, second])
        db.commit()
        movie_id, cinema_id, hall_id, first_id = movie.id, cinema.id, hall.id, first.id
        second_start = second.start_at

    with TestClient(app) as client:
        headers = _admin_headers(client)

        # Customers and anonymous users cannot read admin lists
        assert client.get("/api/v1/admin/showtimes").status_code == 401

        movies = client.get("/api/v1/admin/movies", params={"status": "inactive"}, headers=headers)
        assert movies.status_code == 200
        assert str(movie_id) in {m["id"] for m in movies.json()}

        halls = client.get("/api/v1/admin/halls", params={"cinema_id": str(cinema_id)}, headers=headers).json()
        assert [(h["name"], h["seat_count"]) for h in halls] == [("Hall 9", 4)]
        assert len(client.get(f"/api/v1/admin/halls/{hall_id}/seats", headers=headers).json()) == 4

        showtimes = client.get("/api/v1/admin/showtimes", params={"cinema_id": str(cinema_id)}, headers=headers).json()
        assert len(showtimes) == 2
        assert showtimes[0]["capacity"] == 4
        assert showtimes[0]["tickets_sold"] == 0
        assert showtimes[0]["hall_name"] == "Hall 9"

        for path in ("/api/v1/admin/cinemas", "/api/v1/admin/food", "/api/v1/admin/vouchers"):
            assert client.get(path, headers=headers).status_code == 200

        # Reprice
        res = client.patch(f"/api/v1/admin/showtimes/{first_id}", json={"base_price": "95000"}, headers=headers)
        assert res.status_code == 200
        assert Decimal(res.json()["base_price"]) == Decimal("95000")

        # Moving onto the next screening in the same hall is refused
        clash = client.patch(
            f"/api/v1/admin/showtimes/{first_id}",
            json={
                "start_at": (second_start - timedelta(minutes=30)).isoformat(),
                "end_at": (second_start + timedelta(minutes=90)).isoformat(),
            },
            headers=headers,
        )
        assert clash.status_code == 409

        # Only one of the two times is a validation error
        assert (
            client.patch(
                f"/api/v1/admin/showtimes/{first_id}",
                json={"start_at": (now + timedelta(days=4)).isoformat()},
                headers=headers,
            ).status_code
            == 422
        )

        moved = client.patch(
            f"/api/v1/admin/showtimes/{first_id}",
            json={
                "start_at": (now + timedelta(days=5)).isoformat(),
                "end_at": (now + timedelta(days=5, hours=2)).isoformat(),
            },
            headers=headers,
        )
        assert moved.status_code == 200


def test_dashboard_uses_vietnam_days_and_reports_hall_performance() -> None:
    # 18:30 UTC on 10 Jan = 01:30 on 11 Jan in Vietnam
    paid_at = datetime(2031, 1, 10, 18, 30, tzinfo=timezone.utc)
    with SessionLocal() as db:
        buyer = User(
            full_name="Night Buyer",
            email=f"night-{uuid.uuid4().hex[:8]}@example.com",
            password_hash=hash_password("StrongPassword123"),
            role="customer",
            status="active",
        )
        movie = Movie(title=f"Night Movie {uuid.uuid4().hex[:6]}", duration_minutes=100, status="now_showing")
        cinema = Cinema(name=f"Night Cinema {uuid.uuid4().hex[:6]}", address="9 Night St", status="active")
        db.add_all([buyer, movie, cinema])
        db.flush()
        hall = Hall(cinema_id=cinema.id, name="Hall 7", hall_type="standard", rows_count=1, columns_count=4, status="active")
        db.add(hall)
        db.flush()
        seats = [
            Seat(hall_id=hall.id, row_label="A", seat_number=n, seat_type="standard", price_modifier=Decimal("0"), status="active")
            for n in range(1, 5)
        ]
        db.add_all(seats)
        db.flush()
        showtime = Showtime(
            movie_id=movie.id,
            hall_id=hall.id,
            start_at=datetime(2031, 1, 11, 12, 0, tzinfo=timezone.utc),
            end_at=datetime(2031, 1, 11, 14, 0, tzinfo=timezone.utc),
            base_price=Decimal("100000"),
            status="scheduled",
        )
        db.add(showtime)
        db.flush()
        order = Order(
            order_code=f"ORD-{uuid.uuid4().hex[:8].upper()}",
            user_id=buyer.id,
            showtime_id=showtime.id,
            subtotal=Decimal("100000"),
            discount=Decimal("0"),
            total=Decimal("100000"),
            payment_status="paid",
            order_status="confirmed",
            created_at=paid_at,
        )
        db.add(order)
        db.flush()
        db.add(Ticket(ticket_code=f"TK-{uuid.uuid4().hex[:8].upper()}", order_id=order.id, showtime_id=showtime.id, seat_id=seats[0].id, status="issued"))
        db.commit()
        cinema_id, hall_id = cinema.id, hall.id

    with TestClient(app) as client:
        headers = _admin_headers(client)
        params = {"cinema_id": str(cinema_id)}

        night = client.get("/api/v1/admin/dashboard", params={**params, "date_from": "2031-01-11", "date_to": "2031-01-11"}, headers=headers).json()
        assert Decimal(night["revenue"]) == Decimal("100000")
        assert night["revenue_by_day"][0]["date"] == "2031-01-11"
        assert night["tickets_sold"] == 1
        assert Decimal(night["occupancy_rate"]) == Decimal("25")

        before = client.get("/api/v1/admin/dashboard", params={**params, "date_from": "2031-01-10", "date_to": "2031-01-10"}, headers=headers).json()
        assert before["paid_orders"] == 0

        halls = client.get("/api/v1/admin/dashboard/halls", params={**params, "date_from": "2031-01-11", "date_to": "2031-01-11"}, headers=headers).json()
        assert len(halls) == 1
        assert halls[0]["hall_id"] == str(hall_id)
        assert (halls[0]["showtimes"], halls[0]["seats_offered"], halls[0]["tickets_sold"]) == (1, 4, 1)
        assert Decimal(halls[0]["revenue"]) == Decimal("100000")


def test_admin_user_list_filters_and_stats() -> None:
    suffix = uuid.uuid4().hex[:8]
    with SessionLocal() as db:
        buyer = User(
            full_name=f"Tim Buyer {suffix}",
            email=f"buyer-{suffix}@example.com",
            phone="0909000111",
            password_hash=hash_password("Password12345"),
            role="customer",
            status="active",
        )
        blocked = User(
            full_name=f"Tim Blocked {suffix}",
            email=f"blocked-{suffix}@example.com",
            password_hash=hash_password("Password12345"),
            role="staff",
            status="locked",
        )
        db.add_all([buyer, blocked])
        db.commit()
        buyer_id = str(buyer.id)

    with TestClient(app) as client:
        headers = _admin_headers(client)

        found = client.get("/api/v1/admin/users", params={"q": suffix}, headers=headers)
        assert found.status_code == 200
        assert {u["email"] for u in found.json()} == {f"buyer-{suffix}@example.com", f"blocked-{suffix}@example.com"}
        row = next(u for u in found.json() if u["id"] == buyer_id)
        assert row["paid_orders"] == 0
        assert float(row["total_spent"]) == 0

        by_email = client.get("/api/v1/admin/users", params={"q": f"BUYER-{suffix}"}, headers=headers).json()
        assert [u["id"] for u in by_email] == [buyer_id]

        only_blocked = client.get(
            "/api/v1/admin/users", params={"q": suffix, "status": "blocked"}, headers=headers
        ).json()
        assert [u["email"] for u in only_blocked] == [f"blocked-{suffix}@example.com"]

        staff = client.get("/api/v1/admin/users", params={"q": suffix, "role": "staff"}, headers=headers).json()
        assert [u["role"] for u in staff] == ["staff"]

        stats = client.get("/api/v1/admin/users/stats", headers=headers)
        assert stats.status_code == 200
        body = stats.json()
        assert body["total"] == body["customer"] + body["staff"] + body["admin"]
        assert body["blocked"] >= 1

        promote = client.patch(f"/api/v1/admin/users/{buyer_id}", json={"role": "staff"}, headers=headers)
        assert promote.status_code == 200
        assert promote.json()["role"] == "staff"
