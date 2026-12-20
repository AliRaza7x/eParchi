import datetime
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from psycopg.errors import UniqueViolation
from db import get_conn, query, query_one
from security import require
from events import make_event, publish
from appointments import free_slots, ONLINE_CONSULTATIONS

router = APIRouter()
patient_only = require("patient")


class BookIn(BaseModel):
    date: datetime.date
    time: str
    kind: str = "clinic"
    reason: str = ""


class FeedbackIn(BaseModel):
    visit_id: int
    rating: int
    comment: str = ""


@router.get("/api/portal/me")
def my_record(user=Depends(patient_only)):
    pid = user["patient_id"]
    patient = query_one("SELECT id, patient_code, name, phone, age, gender, created_at FROM patients WHERE id = %s", (pid,))
    visits = query(
        "SELECT v.id, v.visit_datetime, v.complaint_category, v.diagnosis, v.prescription, "
        "u.full_name AS doctor, f.due_date AS followup_due, f.status AS followup_status, "
        "fb.rating, fb.comment AS feedback_comment "
        "FROM visits v LEFT JOIN users u ON u.id = v.recorded_by "
        "LEFT JOIN followups f ON f.visit_id = v.id "
        "LEFT JOIN feedback fb ON fb.visit_id = v.id "
        "WHERE v.patient_id = %s ORDER BY v.visit_datetime DESC",
        (pid,),
    )
    next_followup = query_one(
        "SELECT due_date FROM followups WHERE patient_id = %s AND status = 'pending' ORDER BY due_date LIMIT 1", (pid,)
    )
    return {"patient": patient, "visits": visits, "next_followup": next_followup}


@router.get("/api/portal/appointments")
def my_appointments(user=Depends(patient_only)):
    return {
        "items": query(
            "SELECT id, appointment_date, to_char(appointment_time, 'HH24:MI') AS time, kind, reason, status, meeting_link "
            "FROM appointments WHERE patient_id = %s ORDER BY appointment_date DESC, appointment_time DESC, id DESC",
            (user["patient_id"],),
        ),
        "online_enabled": ONLINE_CONSULTATIONS,
    }


@router.get("/api/portal/slots")
def slots(date: datetime.date, user=Depends(patient_only)):
    return {"date": date, "slots": free_slots(date)}


@router.post("/api/portal/appointments")
def book(data: BookIn, user=Depends(patient_only)):
    pid = user["patient_id"]
    if data.kind not in ("clinic", "online"):
        raise HTTPException(400, "Choose clinic visit or online consultation")
    if data.kind == "online" and not ONLINE_CONSULTATIONS:
        raise HTTPException(400, "This clinic does not offer online consultations")
    if data.time not in free_slots(data.date):
        raise HTTPException(409, "That time is not available. Please pick another slot")
    if query_one(
        "SELECT id FROM appointments WHERE patient_id = %s AND status IN ('booked', 'confirmed') AND appointment_date >= current_date",
        (pid,),
    ):
        raise HTTPException(409, "You already have an upcoming appointment. Cancel it first to book a new one")
    try:
        with get_conn() as conn:
            appointment = conn.execute(
                "INSERT INTO appointments (patient_id, appointment_date, appointment_time, kind, reason) "
                "VALUES (%s, %s, %s, %s, %s) RETURNING id",
                (pid, data.date, data.time, data.kind, data.reason.strip()[:300]),
            ).fetchone()
    except UniqueViolation:
        raise HTTPException(409, "Someone just booked that time. Please pick another slot")
    publish([make_event("appointment_booked", pid, {
        "appointment_id": appointment["id"],
        "kind": data.kind,
        "date": data.date.isoformat(),
    })])
    return {"ok": True, "id": appointment["id"]}


@router.post("/api/portal/appointments/{appointment_id}/cancel")
def cancel(appointment_id: int, user=Depends(patient_only)):
    with get_conn() as conn:
        row = conn.execute(
            "UPDATE appointments SET status = 'cancelled' WHERE id = %s AND patient_id = %s "
            "AND status IN ('booked', 'confirmed') RETURNING id",
            (appointment_id, user["patient_id"]),
        ).fetchone()
    if not row:
        raise HTTPException(404, "Appointment not found")
    return {"ok": True}


@router.post("/api/portal/feedback")
def give_feedback(data: FeedbackIn, user=Depends(patient_only)):
    pid = user["patient_id"]
    if not 1 <= data.rating <= 5:
        raise HTTPException(400, "Rating must be from 1 to 5 stars")
    if not query_one("SELECT id FROM visits WHERE id = %s AND patient_id = %s", (data.visit_id, pid)):
        raise HTTPException(404, "Visit not found")
    try:
        with get_conn() as conn:
            conn.execute(
                "INSERT INTO feedback (patient_id, visit_id, rating, comment) VALUES (%s, %s, %s, %s)",
                (pid, data.visit_id, data.rating, data.comment.strip()[:500]),
            )
    except UniqueViolation:
        raise HTTPException(409, "You have already given feedback for this visit")
    publish([make_event("feedback_submitted", pid, {"visit_id": data.visit_id, "rating": data.rating})])
    return {"ok": True}
