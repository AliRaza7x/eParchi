import os
import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from db import get_conn, query, query_one
from security import require
from audit import log

router = APIRouter()

ONLINE_CONSULTATIONS = os.getenv("ONLINE_CONSULTATIONS", "true") == "true"
MORNING = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30"]
EVENING = ["17:00", "17:30", "18:00", "18:30", "19:00", "19:30", "20:00", "20:30"]
SLOTS = MORNING + EVENING
BOOK_AHEAD_DAYS = 30


def free_slots(day):
    today = datetime.date.today()
    if day < today or day > today + datetime.timedelta(days=BOOK_AHEAD_DAYS) or day.weekday() == 6:
        return []
    taken = query(
        "SELECT to_char(appointment_time, 'HH24:MI') AS t FROM appointments "
        "WHERE appointment_date = %s AND status <> 'cancelled'",
        (day,),
    )
    taken = {row["t"] for row in taken}
    now = datetime.datetime.now().strftime("%H:%M")
    return [s for s in SLOTS if s not in taken and (day > today or s > now)]


class AppointmentUpdate(BaseModel):
    status: str
    meeting_link: Optional[str] = None


@router.get("/api/appointments")
def list_appointments(when: str = "upcoming", user=Depends(require("doctor", "staff"))):
    where = {
        "today": "a.appointment_date = current_date",
        "upcoming": "a.appointment_date >= current_date AND a.status IN ('booked', 'confirmed')",
        "past": "a.appointment_date < current_date OR a.status IN ('completed', 'cancelled')",
    }.get(when, "TRUE")
    order = "DESC" if when == "past" else "ASC"
    rows = query(
        "SELECT a.*, to_char(a.appointment_time, 'HH24:MI') AS time, p.patient_code, p.name, p.phone "
        "FROM appointments a JOIN patients p ON p.id = a.patient_id "
        f"WHERE {where} ORDER BY a.appointment_date {order}, a.appointment_time {order} LIMIT 200"
    )
    counts = query_one(
        "SELECT count(*) FILTER (WHERE appointment_date = current_date AND status <> 'cancelled') AS today, "
        "count(*) FILTER (WHERE appointment_date >= current_date AND status IN ('booked', 'confirmed')) AS upcoming, "
        "count(*) FILTER (WHERE status = 'booked' AND appointment_date >= current_date) AS to_confirm "
        "FROM appointments"
    )
    return {"items": rows, "counts": counts}


@router.patch("/api/appointments/{appointment_id}")
def update_appointment(appointment_id: int, data: AppointmentUpdate, user=Depends(require("doctor", "staff"))):
    appointment = query_one("SELECT * FROM appointments WHERE id = %s", (appointment_id,))
    if not appointment:
        raise HTTPException(404, "Appointment not found")
    allowed = {
        "booked": ["confirmed", "completed", "cancelled"],
        "confirmed": ["completed", "cancelled"],
    }.get(appointment["status"], [])
    if data.status not in allowed:
        raise HTTPException(400, f"A {appointment['status']} appointment cannot be marked {data.status}")
    link = (data.meeting_link or appointment["meeting_link"] or "").strip()
    if data.status == "confirmed" and appointment["kind"] == "online" and not link.startswith(("http://", "https://")):
        raise HTTPException(400, "Add a video call link (starting with https://) to confirm an online consultation")
    with get_conn() as conn:
        updated = conn.execute(
            "UPDATE appointments SET status = %s, meeting_link = %s WHERE id = %s RETURNING *",
            (data.status, link or None, appointment_id),
        ).fetchone()
    log(user, f"marked appointment {data.status}", appointment["patient_id"])
    return updated
