import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError

from app.dependencies import AdminUser, DbSession
from app.models import (
    AuthSession,
    Cinema,
    FoodItem,
    Hall,
    Movie,
    Order,
    Seat,
    SeatHold,
    Showtime,
    Ticket,
    User,
    Voucher,
)
from app.routers.orders import _order_response
from app.routers.seats import seat_socket_manager
from app.schemas import (
    AdminCinemaCreate,
    AdminCinemaUpdate,
    AdminFoodCreate,
    AdminFoodUpdate,
    AdminHallCreate,
    AdminHallStatusUpdate,
    AdminMovieCreate,
    AdminMovieUpdate,
    AdminSeatLayoutCreate,
    AdminFoodOut,
    AdminHallOut,
    AdminSeatOut,
    AdminSeatStatusUpdate,
    AdminShowtimeCreate,
    AdminShowtimeOut,
    AdminShowtimeUpdate,
    AdminVoucherOut,
    AdminUserUpdate,
    AdminVoucherCreate,
    AdminVoucherUpdate,
    CinemaOut,
    DashboardOut,
    HallPerformanceOut,
    FoodOut,
    MovieOut,
    OrderOut,
    AdminUserOut,
    AdminUserStats,
    UserPublic,
)

router = APIRouter(prefix="/admin", tags=["Administration"])

VN_TZ = timezone(timedelta(hours=7))


def _vn_day_bounds(date_from: date | None, date_to: date | None) -> tuple[datetime | None, datetime | None]:
    """Calendar days are Vietnam days: [00:00 of date_from, 00:00 after date_to) in UTC+7."""
    if date_from and date_to and date_to < date_from:
        raise HTTPException(status_code=422, detail="date_to must be on or after date_from")
    start = datetime.combine(date_from, time.min, tzinfo=VN_TZ) if date_from else None
    end = datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=VN_TZ) if date_to else None
    # Compare in UTC: SQLite (tests) compares timestamps as text
    return (
        start.astimezone(timezone.utc) if start else None,
        end.astimezone(timezone.utc) if end else None,
    )


# ---------------------------------------------------------------------------
# Read-only lists for the admin screens (include inactive / cancelled records)
# ---------------------------------------------------------------------------


@router.get("/movies", response_model=list[MovieOut])
def admin_list_movies(
    user: AdminUser,
    db: DbSession,
    q: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status", max_length=16),
) -> list[Movie]:
    del user
    query = select(Movie)
    if q:
        query = query.where(Movie.title.ilike(f"%{q.strip()}%"))
    if status_filter:
        query = query.where(Movie.status == status_filter)
    return list(db.scalars(query.order_by(Movie.title)).all())


@router.get("/cinemas", response_model=list[CinemaOut])
def admin_list_cinemas(user: AdminUser, db: DbSession) -> list[Cinema]:
    del user
    return list(db.scalars(select(Cinema).order_by(Cinema.name)).all())


@router.get("/halls", response_model=list[AdminHallOut])
def admin_list_halls(user: AdminUser, db: DbSession, cinema_id: uuid.UUID | None = None) -> list[AdminHallOut]:
    del user
    seat_counts = (
        select(Seat.hall_id, func.count(Seat.id).label("seat_count"))
        .where(Seat.status == "active")
        .group_by(Seat.hall_id)
        .subquery()
    )
    query = (
        select(Hall, Cinema.name, func.coalesce(seat_counts.c.seat_count, 0))
        .join(Cinema, Hall.cinema_id == Cinema.id)
        .outerjoin(seat_counts, seat_counts.c.hall_id == Hall.id)
        .order_by(Cinema.name, Hall.name)
    )
    if cinema_id:
        query = query.where(Hall.cinema_id == cinema_id)
    return [
        AdminHallOut(
            id=hall.id,
            cinema_id=hall.cinema_id,
            cinema_name=cinema_name,
            name=hall.name,
            hall_type=hall.hall_type,
            rows_count=hall.rows_count,
            columns_count=hall.columns_count,
            status=hall.status,
            seat_count=seat_count,
        )
        for hall, cinema_name, seat_count in db.execute(query).all()
    ]


@router.get("/halls/{hall_id}/seats", response_model=list[AdminSeatOut])
def admin_list_hall_seats(hall_id: uuid.UUID, user: AdminUser, db: DbSession) -> list[Seat]:
    del user
    if db.get(Hall, hall_id) is None:
        raise HTTPException(status_code=404, detail="Hall not found")
    return list(
        db.scalars(select(Seat).where(Seat.hall_id == hall_id).order_by(Seat.row_label, Seat.seat_number)).all()
    )


@router.get("/showtimes", response_model=list[AdminShowtimeOut])
def admin_list_showtimes(
    user: AdminUser,
    db: DbSession,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    cinema_id: uuid.UUID | None = None,
    movie_id: uuid.UUID | None = None,
    status_filter: str | None = Query(default=None, alias="status", max_length=16),
    limit: int = Query(default=200, ge=1, le=500),
) -> list[AdminShowtimeOut]:
    """Showtimes with sold/capacity counts. Dates are calendar days in Vietnam time (UTC+7)."""
    del user
    sold = (
        select(Ticket.showtime_id, func.count(Ticket.id).label("sold"))
        .where(Ticket.status.in_(("issued", "checked_in")))
        .group_by(Ticket.showtime_id)
        .subquery()
    )
    capacity = (
        select(Seat.hall_id, func.count(Seat.id).label("capacity"))
        .where(Seat.status == "active")
        .group_by(Seat.hall_id)
        .subquery()
    )
    query = (
        select(
            Showtime,
            Movie.title,
            Hall.name,
            Cinema.id,
            Cinema.name,
            func.coalesce(sold.c.sold, 0),
            func.coalesce(capacity.c.capacity, 0),
        )
        .join(Movie, Showtime.movie_id == Movie.id)
        .join(Hall, Showtime.hall_id == Hall.id)
        .join(Cinema, Hall.cinema_id == Cinema.id)
        .outerjoin(sold, sold.c.showtime_id == Showtime.id)
        .outerjoin(capacity, capacity.c.hall_id == Hall.id)
    )
    start, end = _vn_day_bounds(date_from, date_to)
    if start:
        query = query.where(Showtime.start_at >= start)
    if end:
        query = query.where(Showtime.start_at < end)
    if cinema_id:
        query = query.where(Hall.cinema_id == cinema_id)
    if movie_id:
        query = query.where(Showtime.movie_id == movie_id)
    if status_filter:
        query = query.where(Showtime.status == status_filter)
    rows = db.execute(query.order_by(Showtime.start_at, Cinema.name, Hall.name).limit(limit)).all()
    return [
        AdminShowtimeOut(
            id=showtime.id,
            movie_id=showtime.movie_id,
            movie_title=movie_title,
            cinema_id=cinema_id_value,
            cinema_name=cinema_name,
            hall_id=showtime.hall_id,
            hall_name=hall_name,
            start_at=showtime.start_at,
            end_at=showtime.end_at,
            base_price=showtime.base_price,
            language=showtime.language,
            status=showtime.status,
            tickets_sold=sold_count,
            capacity=capacity_count,
        )
        for showtime, movie_title, hall_name, cinema_id_value, cinema_name, sold_count, capacity_count in rows
    ]


@router.get("/food", response_model=list[AdminFoodOut])
def admin_list_food(user: AdminUser, db: DbSession) -> list[FoodItem]:
    del user
    return list(db.scalars(select(FoodItem).order_by(FoodItem.category, FoodItem.name)).all())


@router.get("/vouchers", response_model=list[AdminVoucherOut])
def admin_list_vouchers(user: AdminUser, db: DbSession) -> list[Voucher]:
    del user
    return list(db.scalars(select(Voucher).order_by(Voucher.code)).all())


@router.post("/movies", response_model=MovieOut, status_code=status.HTTP_201_CREATED)
def create_movie(payload: AdminMovieCreate, user: AdminUser, db: DbSession) -> Movie:
    del user
    movie = Movie(**payload.model_dump())
    db.add(movie)
    db.commit()
    db.refresh(movie)
    return movie


@router.patch("/movies/{movie_id}", response_model=MovieOut)
def update_movie(
    movie_id: uuid.UUID,
    payload: AdminMovieUpdate,
    user: AdminUser,
    db: DbSession,
) -> Movie:
    del user
    movie = db.scalar(select(Movie).where(Movie.id == movie_id).with_for_update())
    if movie is None:
        raise HTTPException(status_code=404, detail="Movie not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(movie, field, value)
    db.commit()
    db.refresh(movie)
    return movie


@router.delete("/movies/{movie_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_movie(movie_id: uuid.UUID, user: AdminUser, db: DbSession) -> None:
    del user
    movie = db.scalar(select(Movie).where(Movie.id == movie_id).with_for_update())
    if movie is None:
        raise HTTPException(status_code=404, detail="Movie not found")
    movie.status = "inactive"
    db.commit()


@router.post("/cinemas", response_model=CinemaOut, status_code=status.HTTP_201_CREATED)
def create_cinema(payload: AdminCinemaCreate, user: AdminUser, db: DbSession) -> Cinema:
    del user
    cinema = Cinema(name=payload.name, address=payload.address)
    db.add(cinema)
    db.commit()
    db.refresh(cinema)
    return cinema


@router.patch("/cinemas/{cinema_id}")
def update_cinema(
    cinema_id: uuid.UUID,
    payload: AdminCinemaUpdate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    cinema = db.scalar(select(Cinema).where(Cinema.id == cinema_id).with_for_update())
    if cinema is None:
        raise HTTPException(status_code=404, detail="Cinema not found")
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("status") == "inactive":
        upcoming = db.scalar(
            select(Showtime.id)
            .join(Hall, Showtime.hall_id == Hall.id)
            .where(
                Hall.cinema_id == cinema.id,
                Showtime.status == "scheduled",
                Showtime.start_at > datetime.now(timezone.utc),
            )
            .limit(1)
        )
        if upcoming is not None:
            raise HTTPException(status_code=409, detail="Cancel upcoming showtimes before deactivating this cinema")
    for field, value in updates.items():
        setattr(cinema, field, value)
    db.commit()
    return {"id": cinema.id, "name": cinema.name, "address": cinema.address, "status": cinema.status}


@router.post("/halls", status_code=status.HTTP_201_CREATED)
def create_hall(payload: AdminHallCreate, user: AdminUser, db: DbSession) -> dict[str, object]:
    del user
    cinema = db.scalar(select(Cinema).where(Cinema.id == payload.cinema_id).with_for_update())
    if cinema is None or cinema.status != "active":
        raise HTTPException(status_code=404, detail="Active cinema not found")
    hall = Hall(**payload.model_dump())
    db.add(hall)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A hall with this name already exists in the cinema") from None
    db.refresh(hall)
    return {
        "id": hall.id,
        "cinema_id": hall.cinema_id,
        "name": hall.name,
        "hall_type": hall.hall_type,
        "rows_count": hall.rows_count,
        "columns_count": hall.columns_count,
        "status": hall.status,
    }


@router.patch("/halls/{hall_id}/status")
def update_hall_status(
    hall_id: uuid.UUID,
    payload: AdminHallStatusUpdate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    hall = db.scalar(select(Hall).where(Hall.id == hall_id).with_for_update())
    if hall is None:
        raise HTTPException(status_code=404, detail="Hall not found")
    if payload.status == "inactive":
        upcoming = db.scalar(
            select(Showtime.id).where(
                Showtime.hall_id == hall.id,
                Showtime.status == "scheduled",
                Showtime.start_at > datetime.now(timezone.utc),
            ).limit(1)
        )
        if upcoming is not None:
            raise HTTPException(status_code=409, detail="Cancel upcoming showtimes before deactivating this hall")
    hall.status = payload.status
    db.commit()
    return {"id": hall.id, "status": hall.status}


@router.put("/halls/{hall_id}/seats", status_code=status.HTTP_201_CREATED)
def create_seat_layout(
    hall_id: uuid.UUID,
    payload: AdminSeatLayoutCreate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    hall = db.scalar(select(Hall).where(Hall.id == hall_id).with_for_update())
    if hall is None or hall.status != "active":
        raise HTTPException(status_code=404, detail="Active hall not found")
    if db.scalar(select(Seat.id).where(Seat.hall_id == hall.id).limit(1)) is not None:
        raise HTTPException(status_code=409, detail="Seat layout already exists; use a dedicated layout migration")
    if any(seat.seat_number > hall.columns_count for seat in payload.seats):
        raise HTTPException(status_code=422, detail="Seat number exceeds the hall column count")
    if len({seat.row_label for seat in payload.seats}) > hall.rows_count:
        raise HTTPException(status_code=422, detail="Seat rows exceed the hall row count")
    seats = [Seat(hall_id=hall.id, **seat.model_dump()) for seat in payload.seats]
    db.add_all(seats)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Seat layout conflicts with an existing seat") from None
    return {"hall_id": hall.id, "created_seats": len(seats)}


@router.patch("/seats/{seat_id}/status")
def update_seat_status(
    seat_id: uuid.UUID,
    payload: AdminSeatStatusUpdate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    seat = db.scalar(select(Seat).where(Seat.id == seat_id).with_for_update())
    if seat is None:
        raise HTTPException(status_code=404, detail="Seat not found")
    if payload.status == "inactive":
        active_hold = db.scalar(
            select(SeatHold.id)
            .join(Showtime, SeatHold.showtime_id == Showtime.id)
            .where(
                SeatHold.seat_id == seat.id,
                SeatHold.released_at.is_(None),
                SeatHold.expires_at > datetime.now(timezone.utc),
            )
            .limit(1)
        )
        issued_ticket = db.scalar(
            select(Ticket.id)
            .where(
                Ticket.seat_id == seat.id,
                Ticket.status.in_(("issued", "checked_in")),
            )
            .limit(1)
        )
        if active_hold is not None or issued_ticket is not None:
            raise HTTPException(status_code=409, detail="Cannot deactivate a seat with an active hold or ticket")
    seat.status = payload.status
    db.commit()
    return {"id": seat.id, "status": seat.status}


@router.post("/showtimes", status_code=status.HTTP_201_CREATED)
def create_showtime(
    payload: AdminShowtimeCreate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    hall = db.scalar(select(Hall).where(Hall.id == payload.hall_id).with_for_update())
    movie = db.scalar(select(Movie).where(Movie.id == payload.movie_id).with_for_update())
    cinema = db.scalar(
        select(Cinema).where(Cinema.id == hall.cinema_id).with_for_update()
    ) if hall is not None else None
    if (
        hall is None
        or hall.status != "active"
        or cinema is None
        or cinema.status != "active"
        or movie is None
        or movie.status == "inactive"
    ):
        raise HTTPException(status_code=404, detail="Active movie and hall are required")
    if payload.start_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="Showtime must be scheduled in the future")
    if db.scalar(select(Seat.id).where(Seat.hall_id == hall.id).limit(1)) is None:
        raise HTTPException(status_code=409, detail="Create the hall seat layout before scheduling a showtime")
    overlap = db.scalar(
        select(Showtime.id).where(
            Showtime.hall_id == hall.id,
            Showtime.status == "scheduled",
            Showtime.start_at < payload.end_at,
            Showtime.end_at > payload.start_at,
        ).limit(1)
    )
    if overlap is not None:
        raise HTTPException(status_code=409, detail="Showtime overlaps an existing screening in this hall")
    showtime = Showtime(**payload.model_dump())
    db.add(showtime)
    db.commit()
    db.refresh(showtime)
    return {
        "id": showtime.id,
        "movie_id": showtime.movie_id,
        "hall_id": showtime.hall_id,
        "start_at": showtime.start_at,
        "end_at": showtime.end_at,
        "base_price": showtime.base_price,
        "language": showtime.language,
        "status": showtime.status,
    }


@router.patch("/showtimes/{showtime_id}")
def update_showtime(
    showtime_id: uuid.UUID,
    payload: AdminShowtimeUpdate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    """Change price/language any time before the show; move the time only while no ticket is sold."""
    del user
    showtime = db.scalar(select(Showtime).where(Showtime.id == showtime_id).with_for_update())
    if showtime is None:
        raise HTTPException(status_code=404, detail="Showtime not found")
    now = datetime.now(timezone.utc)
    if showtime.status != "scheduled" or showtime.start_at <= now:
        raise HTTPException(status_code=409, detail="Only upcoming scheduled showtimes can be edited")
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=422, detail="At least one field must be provided")
    if "start_at" in updates:
        if payload.start_at <= now:
            raise HTTPException(status_code=422, detail="Showtime must be scheduled in the future")
        if db.scalar(
            select(Ticket.id)
            .where(Ticket.showtime_id == showtime.id, Ticket.status.in_(("issued", "checked_in")))
            .limit(1)
        ):
            raise HTTPException(status_code=409, detail="Cannot move a showtime that already has tickets")
        overlap = db.scalar(
            select(Showtime.id).where(
                Showtime.id != showtime.id,
                Showtime.hall_id == showtime.hall_id,
                Showtime.status == "scheduled",
                Showtime.start_at < payload.end_at,
                Showtime.end_at > payload.start_at,
            ).limit(1)
        )
        if overlap is not None:
            raise HTTPException(status_code=409, detail="Showtime overlaps an existing screening in this hall")
    for field, value in updates.items():
        setattr(showtime, field, value)
    db.commit()
    db.refresh(showtime)
    return {
        "id": showtime.id,
        "start_at": showtime.start_at,
        "end_at": showtime.end_at,
        "base_price": showtime.base_price,
        "language": showtime.language,
        "status": showtime.status,
    }


@router.patch("/showtimes/{showtime_id}/cancel", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_showtime(showtime_id: uuid.UUID, user: AdminUser, db: DbSession) -> None:
    del user
    showtime = db.scalar(select(Showtime).where(Showtime.id == showtime_id).with_for_update())
    if showtime is None:
        raise HTTPException(status_code=404, detail="Showtime not found")
    if db.scalar(
        select(Ticket.id)
        .where(Ticket.showtime_id == showtime.id, Ticket.status.in_(("issued", "checked_in")))
        .limit(1)
    ):
        raise HTTPException(status_code=409, detail="Cannot cancel a showtime with issued tickets")
    showtime.status = "cancelled"
    now = datetime.now(timezone.utc)
    released_seats = db.scalars(
        select(SeatHold.seat_id).where(
            SeatHold.showtime_id == showtime.id,
            SeatHold.released_at.is_(None),
        )
    ).all()
    db.execute(
        update(SeatHold)
        .where(SeatHold.showtime_id == showtime.id, SeatHold.released_at.is_(None))
        .values(released_at=now)
    )
    db.commit()
    await seat_socket_manager.publish(showtime.id, released_seats)


@router.post("/food", response_model=FoodOut, status_code=status.HTTP_201_CREATED)
def create_food(payload: AdminFoodCreate, user: AdminUser, db: DbSession) -> FoodItem:
    del user
    food = FoodItem(**payload.model_dump())
    db.add(food)
    db.commit()
    db.refresh(food)
    return food


@router.patch("/food/{food_id}", response_model=FoodOut)
def update_food(
    food_id: uuid.UUID,
    payload: AdminFoodUpdate,
    user: AdminUser,
    db: DbSession,
) -> FoodItem:
    del user
    food = db.scalar(select(FoodItem).where(FoodItem.id == food_id).with_for_update())
    if food is None:
        raise HTTPException(status_code=404, detail="Food item not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(food, field, value)
    db.commit()
    db.refresh(food)
    return food


@router.post("/vouchers", status_code=status.HTTP_201_CREATED)
def create_voucher(
    payload: AdminVoucherCreate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    voucher = Voucher(
        **{
            **payload.model_dump(),
            "code": payload.code.upper(),
        }
    )
    db.add(voucher)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Voucher code already exists") from None
    db.refresh(voucher)
    return {
        "id": voucher.id,
        "code": voucher.code,
        "voucher_type": voucher.voucher_type,
        "value": voucher.value,
        "min_order": voucher.min_order,
        "max_discount": voucher.max_discount,
        "usage_limit": voucher.usage_limit,
        "status": voucher.status,
    }


@router.patch("/vouchers/{voucher_id}")
def update_voucher(
    voucher_id: uuid.UUID,
    payload: AdminVoucherUpdate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    voucher = db.scalar(select(Voucher).where(Voucher.id == voucher_id).with_for_update())
    if voucher is None:
        raise HTTPException(status_code=404, detail="Voucher not found")
    updates = payload.model_dump(exclude_unset=True)
    updated_value = updates.get("value", voucher.value)
    if voucher.voucher_type == "percent" and updated_value > 100:
        raise HTTPException(status_code=422, detail="Percentage voucher value cannot exceed 100")
    starts_at = updates.get("starts_at", voucher.starts_at)
    ends_at = updates.get("ends_at", voucher.ends_at)
    if starts_at is not None and ends_at is not None and ends_at <= starts_at:
        raise HTTPException(status_code=422, detail="Voucher end must be after start")
    for field, value in updates.items():
        setattr(voucher, field, value)
    db.commit()
    return {
        "id": voucher.id,
        "code": voucher.code,
        "voucher_type": voucher.voucher_type,
        "value": voucher.value,
        "min_order": voucher.min_order,
        "max_discount": voucher.max_discount,
        "usage_limit": voucher.usage_limit,
        "status": voucher.status,
    }


@router.get("/users", response_model=list[AdminUserOut])
def list_users(
    user: AdminUser,
    db: DbSession,
    q: str | None = Query(default=None, max_length=120),
    role: Literal["customer", "staff", "admin"] | None = Query(default=None),
    status_filter: Literal["active", "blocked"] | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
) -> list[AdminUserOut]:
    """Newest first. `q` matches name, email or phone; status "blocked" means inactive or locked."""
    del user
    query = select(User)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.where(or_(User.full_name.ilike(term), User.email.ilike(term), User.phone.ilike(term)))
    if role:
        query = query.where(User.role == role)
    if status_filter == "active":
        query = query.where(User.status == "active")
    elif status_filter == "blocked":
        query = query.where(User.status != "active")
    users = db.scalars(
        query.order_by(User.created_at.desc(), User.email).offset((page - 1) * page_size).limit(page_size)
    ).all()

    totals: dict[uuid.UUID, tuple[int, Decimal]] = {}
    if users:
        rows = db.execute(
            select(Order.user_id, func.count(Order.id), func.coalesce(func.sum(Order.total), 0))
            .where(Order.user_id.in_([u.id for u in users]), Order.payment_status == "paid")
            .group_by(Order.user_id)
        ).all()
        totals = {row[0]: (int(row[1]), Decimal(str(row[2]))) for row in rows}
    out = []
    for u in users:
        paid, spent = totals.get(u.id, (0, Decimal("0")))
        out.append(
            AdminUserOut.model_validate(u).model_copy(update={"paid_orders": paid, "total_spent": spent})
        )
    return out


@router.get("/users/stats", response_model=AdminUserStats)
def user_stats(user: AdminUser, db: DbSession) -> AdminUserStats:
    del user
    by_role = dict(db.execute(select(User.role, func.count(User.id)).group_by(User.role)).all())
    blocked = db.scalar(select(func.count(User.id)).where(User.status != "active")) or 0
    return AdminUserStats(
        total=sum(by_role.values()),
        customer=by_role.get("customer", 0),
        staff=by_role.get("staff", 0),
        admin=by_role.get("admin", 0),
        blocked=blocked,
    )


@router.patch("/users/{user_id}", response_model=UserPublic)
def update_user(
    user_id: uuid.UUID,
    payload: AdminUserUpdate,
    current_admin: AdminUser,
    db: DbSession,
) -> User:
    target = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=422, detail="At least one user field must be provided")
    if target.id == current_admin.id and (
        updates.get("role", target.role) != "admin" or updates.get("status", target.status) != "active"
    ):
        raise HTTPException(status_code=409, detail="Administrators cannot disable or demote themselves")
    for field, value in updates.items():
        setattr(target, field, value)
    if target.status != "active":
        db.execute(
            update(AuthSession)
            .where(AuthSession.user_id == target.id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=datetime.now(timezone.utc))
        )
    db.commit()
    db.refresh(target)
    return target


@router.get("/orders", response_model=list[OrderOut])
def list_all_orders(
    user: AdminUser,
    db: DbSession,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
) -> list[OrderOut]:
    del user
    orders = db.scalars(
        select(Order)
        .order_by(Order.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return [_order_response(db, order) for order in orders]


@router.patch("/orders/{order_id}/cancel", status_code=status.HTTP_204_NO_CONTENT)
async def admin_cancel_order(order_id: uuid.UUID, user: AdminUser, db: DbSession) -> None:
    del user
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.payment_status == "paid":
        raise HTTPException(status_code=409, detail="Paid orders require a separate refund workflow")
    if order.order_status != "pending_payment":
        raise HTTPException(status_code=409, detail="Order is already closed")
    order.order_status = "cancelled"
    released_seats = db.scalars(select(SeatHold.seat_id).where(SeatHold.order_id == order.id)).all()
    db.execute(
        update(SeatHold)
        .where(SeatHold.order_id == order.id, SeatHold.released_at.is_(None))
        .values(released_at=datetime.now(timezone.utc))
    )
    db.commit()
    await seat_socket_manager.publish(order.showtime_id, released_seats)


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(
    user: AdminUser,
    db: DbSession,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    movie_id: uuid.UUID | None = None,
    cinema_id: uuid.UUID | None = None,
) -> DashboardOut:
    """Revenue counts paid orders by purchase time; tickets and occupancy count showtimes by start time."""
    del user
    start, end = _vn_day_bounds(date_from, date_to)
    order_filters = [Order.payment_status == "paid"]
    showtime_filters = [Showtime.status.in_(("scheduled", "completed"))]
    if start:
        order_filters.append(Order.created_at >= start)
        showtime_filters.append(Showtime.start_at >= start)
    if end:
        order_filters.append(Order.created_at < end)
        showtime_filters.append(Showtime.start_at < end)
    if movie_id:
        order_filters.append(Showtime.movie_id == movie_id)
        showtime_filters.append(Showtime.movie_id == movie_id)
    if cinema_id:
        order_filters.append(Hall.cinema_id == cinema_id)
        showtime_filters.append(Hall.cinema_id == cinema_id)

    orders = db.execute(
        select(Order.total, Order.created_at)
        .join(Showtime, Order.showtime_id == Showtime.id)
        .join(Hall, Showtime.hall_id == Hall.id)
        .where(*order_filters)
    ).all()
    # Bucket by Vietnam calendar day in Python: portable across Postgres and SQLite
    by_day: dict[str, list[Decimal | int]] = {}
    revenue = Decimal("0")
    for total, created_at in orders:
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        key = created_at.astimezone(VN_TZ).date().isoformat()
        bucket = by_day.setdefault(key, [Decimal("0"), 0])
        bucket[0] += total
        bucket[1] += 1
        revenue += total

    filtered_showtimes = (
        select(Showtime.id.label("id"), Showtime.hall_id.label("hall_id"))
        .join(Hall, Showtime.hall_id == Hall.id)
        .where(*showtime_filters)
        .subquery()
    )
    tickets_sold = db.scalar(
        select(func.count(Ticket.id))
        .join(filtered_showtimes, filtered_showtimes.c.id == Ticket.showtime_id)
        .where(Ticket.status.in_(("issued", "checked_in")))
    ) or 0
    seat_capacities = (
        select(Seat.hall_id, func.count(Seat.id).label("capacity"))
        .where(Seat.status == "active")
        .group_by(Seat.hall_id)
        .subquery()
    )
    capacity = db.scalar(
        select(func.coalesce(func.sum(seat_capacities.c.capacity), 0))
        .select_from(filtered_showtimes)
        .outerjoin(seat_capacities, seat_capacities.c.hall_id == filtered_showtimes.c.hall_id)
    ) or 0
    return DashboardOut(
        revenue=revenue,
        tickets_sold=tickets_sold,
        paid_orders=len(orders),
        occupancy_rate=(Decimal(tickets_sold) * 100 / Decimal(capacity)) if capacity else Decimal("0"),
        revenue_by_day=[
            {"date": day, "revenue": bucket[0], "paid_orders": bucket[1]} for day, bucket in sorted(by_day.items())
        ],
    )


@router.get("/dashboard/halls", response_model=list[HallPerformanceOut])
def dashboard_halls(
    user: AdminUser,
    db: DbSession,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    cinema_id: uuid.UUID | None = None,
) -> list[HallPerformanceOut]:
    """Per hall, for showtimes starting in the range: tickets sold / seats offered, and paid revenue."""
    del user
    start, end = _vn_day_bounds(date_from, date_to)
    filters = [Showtime.status.in_(("scheduled", "completed"))]
    if start:
        filters.append(Showtime.start_at >= start)
    if end:
        filters.append(Showtime.start_at < end)
    if cinema_id:
        filters.append(Hall.cinema_id == cinema_id)

    seats_per_hall = (
        select(Seat.hall_id, func.count(Seat.id).label("seats"))
        .where(Seat.status == "active")
        .group_by(Seat.hall_id)
        .subquery()
    )
    sold_per_showtime = (
        select(Ticket.showtime_id, func.count(Ticket.id).label("sold"))
        .where(Ticket.status.in_(("issued", "checked_in")))
        .group_by(Ticket.showtime_id)
        .subquery()
    )
    revenue_per_showtime = (
        select(Order.showtime_id, func.sum(Order.total).label("revenue"))
        .where(Order.payment_status == "paid")
        .group_by(Order.showtime_id)
        .subquery()
    )
    rows = db.execute(
        select(
            Hall.id,
            Hall.name,
            Cinema.name,
            func.count(Showtime.id),
            func.coalesce(func.sum(seats_per_hall.c.seats), 0),
            func.coalesce(func.sum(sold_per_showtime.c.sold), 0),
            func.coalesce(func.sum(revenue_per_showtime.c.revenue), Decimal("0")),
        )
        .select_from(Showtime)
        .join(Hall, Showtime.hall_id == Hall.id)
        .join(Cinema, Hall.cinema_id == Cinema.id)
        .outerjoin(seats_per_hall, seats_per_hall.c.hall_id == Hall.id)
        .outerjoin(sold_per_showtime, sold_per_showtime.c.showtime_id == Showtime.id)
        .outerjoin(revenue_per_showtime, revenue_per_showtime.c.showtime_id == Showtime.id)
        .where(*filters)
        .group_by(Hall.id, Hall.name, Cinema.name)
    ).all()
    result = [
        HallPerformanceOut(
            hall_id=hall_id,
            hall_name=hall_name,
            cinema_name=cinema_name,
            showtimes=showtime_count,
            seats_offered=int(seats),
            tickets_sold=int(sold),
            occupancy_rate=(Decimal(int(sold)) * 100 / Decimal(int(seats))) if seats else Decimal("0"),
            revenue=Decimal(revenue),
        )
        for hall_id, hall_name, cinema_name, showtime_count, seats, sold, revenue in rows
    ]
    return sorted(result, key=lambda r: (r.revenue, r.occupancy_rate), reverse=True)
