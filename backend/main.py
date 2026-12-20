import re
import time
import datetime
from collections import Counter
from typing import Optional
from fastapi import FastAPI, Depends, HTTPException
from pydantic import BaseModel
from db import get_conn, query, query_one
from security import hash_password, check_password, make_token, current_user, require
from events import make_event, publish
from audit import log
from stats import summarise
import appointments
import audit
import faqs
import portal

app = FastAPI(title="eParchi API")
app.include_router(appointments.router)
app.include_router(audit.router)
app.include_router(faqs.router)
app.include_router(portal.router)

CATEGORIES = ["Respiratory", "Fever", "Digestive", "Skin", "Pain", "Other"]


class LoginIn(BaseModel):
    username: str
    password: str


class UserIn(BaseModel):
    username: str
    full_name: str
    password: str
    role: str


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    role: Optional[str] = None
    active: Optional[bool] = None
    password: Optional[str] = None


class PatientIn(BaseModel):
    name: str
    phone: str
    age: int
    gender: str
    force: bool = False


class VisitIn(BaseModel):
    complaint_category: str
    diagnosis: str = ""
    prescription: str = ""
    notes: str = ""
    followup_days: Optional[int] = None
    followup_date: Optional[datetime.date] = None


class CancelIn(BaseModel):
    reason: str


class PortalIn(BaseModel):
    password: str


@app.on_event("startup")
def startup():
    for _ in range(30):
        try:
            query("SELECT 1")
            break
        except Exception:
            time.sleep(2)
    if query_one("SELECT count(*) AS n FROM users")["n"] == 0:
        seed = [
            ("admin", "Clinic Admin", "admin123", "admin"),
            ("doctor", "Dr. Sana Iqbal", "doctor123", "doctor"),
            ("staff", "Hamza Ali", "staff123", "staff"),
        ]
        with get_conn() as conn:
            for username, full_name, password, role in seed:
                conn.execute(
                    "INSERT INTO users (username, full_name, password_hash, role) VALUES (%s, %s, %s, %s)",
                    (username, full_name, hash_password(password), role),
                )


@app.get("/api/health")
def health():
    return {"ok": True}


@app.post("/api/auth/login")
def login(data: LoginIn):
    user = query_one("SELECT * FROM users WHERE username = %s", (data.username.strip().lower(),))
    if not user or not check_password(data.password, user["password_hash"]):
        raise HTTPException(401, "Wrong username or password")
    if not user["active"]:
        raise HTTPException(403, "This account has been deactivated")
    return {
        "token": make_token(user),
        "user": {"id": user["id"], "username": user["username"], "full_name": user["full_name"], "role": user["role"]},
    }


@app.get("/api/me")
def me(user=Depends(current_user)):
    return user


@app.get("/api/users")
def list_users(user=Depends(require("admin"))):
    return query("SELECT id, username, full_name, role, active, created_at FROM users WHERE role <> 'patient' ORDER BY id")


@app.post("/api/users")
def create_user(data: UserIn, user=Depends(require("admin"))):
    username = data.username.strip().lower()
    if data.role not in ("doctor", "staff", "admin"):
        raise HTTPException(400, "Role must be doctor, staff or admin")
    if len(data.password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters")
    if not re.fullmatch(r"[a-z0-9_.]{3,30}", username):
        raise HTTPException(400, "Username must be 3-30 letters, numbers, dots or underscores")
    if query_one("SELECT id FROM users WHERE username = %s", (username,)):
        raise HTTPException(409, "That username is already taken")
    with get_conn() as conn:
        return conn.execute(
            "INSERT INTO users (username, full_name, password_hash, role) VALUES (%s, %s, %s, %s) "
            "RETURNING id, username, full_name, role, active, created_at",
            (username, data.full_name.strip(), hash_password(data.password), data.role),
        ).fetchone()


@app.patch("/api/users/{user_id}")
def update_user(user_id: int, data: UserUpdate, user=Depends(require("admin"))):
    target = query_one("SELECT * FROM users WHERE id = %s", (user_id,))
    if not target or target["role"] == "patient":
        raise HTTPException(404, "User not found")
    if user_id == user["id"] and (data.active is False or (data.role and data.role != "admin")):
        raise HTTPException(400, "You cannot deactivate or demote your own account")
    if data.role and data.role not in ("doctor", "staff", "admin"):
        raise HTTPException(400, "Role must be doctor, staff or admin")
    if data.password is not None and len(data.password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters")
    with get_conn() as conn:
        if data.full_name:
            conn.execute("UPDATE users SET full_name = %s WHERE id = %s", (data.full_name.strip(), user_id))
        if data.role:
            conn.execute("UPDATE users SET role = %s WHERE id = %s", (data.role, user_id))
        if data.active is not None:
            conn.execute("UPDATE users SET active = %s WHERE id = %s", (data.active, user_id))
        if data.password:
            conn.execute("UPDATE users SET password_hash = %s WHERE id = %s", (hash_password(data.password), user_id))
        return conn.execute(
            "SELECT id, username, full_name, role, active, created_at FROM users WHERE id = %s", (user_id,)
        ).fetchone()


PATIENT_LIST_SQL = """
SELECT p.id, p.patient_code, p.name, p.phone, p.age, p.gender, p.created_at,
       max(v.visit_datetime) AS last_visit, count(v.id) AS total_visits
FROM patients p
LEFT JOIN visits v ON v.patient_id = p.id
WHERE {where}
GROUP BY p.id
ORDER BY {order}
LIMIT 50
"""


@app.get("/api/patients")
def search_patients(q: str = "", user=Depends(require("doctor", "staff"))):
    q = q.strip()
    digits = re.sub(r"\D", "", q)
    if not q:
        sql = PATIENT_LIST_SQL.format(where="TRUE", order="p.id DESC")
        return query(sql)
    if re.fullmatch(r"[Pp]-?\d+", q) or (digits == q and len(digits) <= 6):
        sql = PATIENT_LIST_SQL.format(where="p.id = %s", order="p.id")
        return query(sql, (int(digits),))
    if digits == re.sub(r"[\s\-+]", "", q) and len(digits) >= 7:
        sql = PATIENT_LIST_SQL.format(where="regexp_replace(p.phone, '\\D', '', 'g') = %s", order="p.id DESC")
        return query(sql, (digits,))
    sql = PATIENT_LIST_SQL.format(where="p.name ILIKE %s", order="p.name")
    return query(sql, (f"%{q}%",))


def clean_patient(data: PatientIn):
    errors = []
    name = " ".join(data.name.split())
    digits = re.sub(r"\D", "", data.phone)
    if len(name) < 2:
        errors.append("Name is required")
    if not re.fullmatch(r"[0-9+\-\s]+", data.phone) or not 10 <= len(digits) <= 13:
        errors.append("Phone must be 10 to 13 digits, for example 0300-1234567")
    if not 0 <= data.age <= 120:
        errors.append("Age must be between 0 and 120")
    if data.gender not in ("Male", "Female", "Other"):
        errors.append("Gender must be Male, Female or Other")
    if errors:
        raise HTTPException(400, ". ".join(errors))
    return name, data.phone.strip(), digits


@app.post("/api/patients")
def create_patient(data: PatientIn, user=Depends(require("doctor", "staff"))):
    name, phone, digits = clean_patient(data)
    if not data.force:
        matches = query(
            "SELECT id, patient_code, name, phone, age FROM patients "
            "WHERE regexp_replace(phone, '\\D', '', 'g') = %s OR similarity(name, %s) > 0.6 LIMIT 5",
            (digits, name),
        )
        if matches:
            raise HTTPException(409, {"message": "Similar patients already exist", "matches": matches})
    with get_conn() as conn:
        patient = conn.execute(
            "INSERT INTO patients (name, phone, age, gender) VALUES (%s, %s, %s, %s) RETURNING *",
            (name, phone, data.age, data.gender),
        ).fetchone()
    publish([make_event("patient_registered", patient["id"], {"age": data.age, "gender": data.gender})])
    log(user, "registered patient", patient["id"])
    return patient


@app.get("/api/patients/{patient_id}")
def get_patient(patient_id: int, user=Depends(require("doctor", "staff"))):
    patient = query_one("SELECT * FROM patients WHERE id = %s", (patient_id,))
    if not patient:
        raise HTTPException(404, "Patient not found")
    visits = query(
        "SELECT v.*, u.full_name AS recorded_by_name, f.due_date AS followup_due, f.status AS followup_status "
        "FROM visits v LEFT JOIN users u ON u.id = v.recorded_by "
        "LEFT JOIN followups f ON f.visit_id = v.id "
        "WHERE v.patient_id = %s ORDER BY v.visit_datetime DESC",
        (patient_id,),
    )
    next_followup = query_one(
        "SELECT * FROM followups WHERE patient_id = %s AND status = 'pending' ORDER BY due_date LIMIT 1",
        (patient_id,),
    )
    appointment_rows = query(
        "SELECT id, appointment_date, to_char(appointment_time, 'HH24:MI') AS time, kind, status "
        "FROM appointments WHERE patient_id = %s ORDER BY appointment_date DESC, appointment_time DESC, id DESC LIMIT 5",
        (patient_id,),
    )
    portal_user = query_one("SELECT username, active FROM users WHERE patient_id = %s", (patient_id,))
    log(user, "viewed patient", patient_id)
    return {
        "patient": patient,
        "visits": visits,
        "next_followup": next_followup,
        "appointments": appointment_rows,
        "portal": portal_user,
        "categories": CATEGORIES,
    }


@app.post("/api/patients/{patient_id}/portal")
def set_portal_password(patient_id: int, data: PortalIn, user=Depends(require("doctor", "staff"))):
    patient = query_one("SELECT id, patient_code, name FROM patients WHERE id = %s", (patient_id,))
    if not patient:
        raise HTTPException(404, "Patient not found")
    if len(data.password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters")
    username = patient["patient_code"].lower()
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO users (username, full_name, password_hash, role, patient_id) VALUES (%s, %s, %s, 'patient', %s) "
            "ON CONFLICT (patient_id) DO UPDATE SET password_hash = EXCLUDED.password_hash, active = TRUE",
            (username, patient["name"], hash_password(data.password), patient_id),
        )
    log(user, "set portal password", patient_id)
    return {"username": patient["patient_code"]}


@app.post("/api/patients/{patient_id}/visits")
def add_visit(patient_id: int, data: VisitIn, user=Depends(require("doctor", "staff"))):
    if data.complaint_category not in CATEGORIES:
        raise HTTPException(400, "Choose a complaint category")
    if data.followup_days is not None and not 1 <= data.followup_days <= 365:
        raise HTTPException(400, "Follow-up days must be between 1 and 365")
    if data.followup_date and data.followup_date <= datetime.date.today():
        raise HTTPException(400, "Follow-up date must be after today")
    if not query_one("SELECT id FROM patients WHERE id = %s", (patient_id,)):
        raise HTTPException(404, "Patient not found")
    events = []
    with get_conn() as conn:
        is_new = conn.execute("SELECT count(*) AS n FROM visits WHERE patient_id = %s", (patient_id,)).fetchone()["n"] == 0
        visit = conn.execute(
            "INSERT INTO visits (patient_id, complaint_category, diagnosis, prescription, notes, recorded_by) "
            "VALUES (%s, %s, %s, %s, %s, %s) RETURNING *",
            (patient_id, data.complaint_category, data.diagnosis.strip(), data.prescription.strip(), data.notes.strip(), user["id"]),
        ).fetchone()
        events.append(make_event("visit_recorded", patient_id, {
            "visit_id": visit["id"],
            "complaint_category": data.complaint_category,
            "is_new": is_new,
        }, visit["visit_datetime"]))
        completed = conn.execute(
            "UPDATE followups SET status = 'completed', completed_visit_id = %s, completed_on = current_date "
            "WHERE patient_id = %s AND status = 'pending' RETURNING id, due_date",
            (visit["id"], patient_id),
        ).fetchall()
        for f in completed:
            events.append(make_event("followup_completed", patient_id, {
                "followup_id": f["id"],
                "due_date": f["due_date"].isoformat(),
                "on_time": f["due_date"] >= datetime.date.today(),
            }))
        due = data.followup_date
        if data.followup_days:
            due = visit["visit_datetime"].date() + datetime.timedelta(days=data.followup_days)
        if due:
            followup = conn.execute(
                "INSERT INTO followups (visit_id, patient_id, due_date) VALUES (%s, %s, %s) RETURNING id",
                (visit["id"], patient_id, due),
            ).fetchone()
            events.append(make_event("followup_created", patient_id, {"followup_id": followup["id"], "due_date": due.isoformat()}))
    publish(events)
    log(user, "recorded visit", patient_id)
    return visit


@app.get("/api/followups")
def list_followups(status: str = "all", user=Depends(require("doctor", "staff"))):
    where = {
        "overdue": "f.due_date < current_date",
        "today": "f.due_date = current_date",
        "upcoming": "f.due_date > current_date",
    }.get(status, "TRUE")
    rows = query(
        "SELECT f.id, f.due_date, f.visit_id, p.id AS patient_id, p.patient_code, p.name, p.phone, "
        "current_date - f.due_date AS days_overdue, "
        "(SELECT complaint_category FROM visits WHERE id = f.visit_id) AS complaint "
        f"FROM followups f JOIN patients p ON p.id = f.patient_id WHERE f.status = 'pending' AND {where} "
        "ORDER BY f.due_date LIMIT 200"
    )
    counts = query_one(
        "SELECT count(*) FILTER (WHERE due_date < current_date) AS overdue, "
        "count(*) FILTER (WHERE due_date = current_date) AS today, "
        "count(*) FILTER (WHERE due_date > current_date) AS upcoming "
        "FROM followups WHERE status = 'pending'"
    )
    return {"items": rows, "counts": counts}


@app.post("/api/followups/{followup_id}/cancel")
def cancel_followup(followup_id: int, data: CancelIn, user=Depends(require("doctor", "staff"))):
    if not data.reason.strip():
        raise HTTPException(400, "Please give a reason")
    with get_conn() as conn:
        row = conn.execute(
            "UPDATE followups SET status = 'cancelled', cancel_reason = %s WHERE id = %s AND status = 'pending' RETURNING id",
            (data.reason.strip(), followup_id),
        ).fetchone()
    if not row:
        raise HTTPException(404, "Follow-up not found")
    patient = query_one("SELECT patient_id FROM followups WHERE id = %s", (followup_id,))
    log(user, "cancelled follow-up", patient["patient_id"])
    return {"ok": True}


EMPTY_DAY = {
    "visits": 0, "new_patients": 0, "followups_created": 0, "followups_completed": 0, "followups_on_time": 0,
    "appointments": 0, "online_consultations": 0, "feedback_count": 0, "rating_total": 0,
}


def stats_for_period(first_day):
    today = datetime.date.today()
    totals = {row["day"]: row for row in query(
        "SELECT * FROM analytics.daily_stats WHERE day >= %s AND day < current_date", (first_day,)
    )}
    visits = query(
        "SELECT day, hour, category, visits FROM analytics.daily_visits WHERE day >= %s AND day < current_date",
        (first_day,),
    )
    live_totals, live_visits = summarise(today)
    totals[today] = live_totals
    visits += [{"day": today, **row} for row in live_visits]
    return totals, visits


@app.get("/api/dashboard/day")
def dashboard_day(date: datetime.date, user=Depends(require("doctor", "admin"))):
    totals, visits = stats_for_period(date)
    day_totals = totals.get(date, EMPTY_DAY)
    rows = [row for row in visits if row["day"] == date]
    hours, complaints = Counter(), Counter()
    for row in rows:
        hours[row["hour"]] += row["visits"]
        complaints[row["category"]] += row["visits"]
    return {
        "date": date,
        "visits": day_totals["visits"],
        "new": day_totals["new_patients"],
        "returning": day_totals["visits"] - day_totals["new_patients"],
        "hours": [{"hour": h, "visits": n} for h, n in sorted(hours.items())],
        "complaints": [{"category": c, "visits": n} for c, n in complaints.most_common()],
        "followups": {"created": day_totals["followups_created"], "completed": day_totals["followups_completed"]},
    }


@app.get("/api/dashboard")
def dashboard(days: int = 30, user=Depends(require("doctor", "admin"))):
    days = max(7, min(days, 365))
    today = datetime.date.today()
    first_day = today - datetime.timedelta(days=days - 1)
    totals, visits = stats_for_period(first_day)

    daily = []
    sums = Counter()
    for i in range(days):
        day = first_day + datetime.timedelta(days=i)
        t = totals.get(day, EMPTY_DAY)
        daily.append({"day": day.isoformat(), "visits": t["visits"], "new": t["new_patients"]})
        for key in EMPTY_DAY:
            sums[key] += t[key]

    by_day_category, peak, complaints = Counter(), Counter(), Counter()
    for row in visits:
        by_day_category[(row["day"].isoformat(), row["category"])] += row["visits"]
        peak[(row["day"].isoweekday(), row["hour"])] += row["visits"]
        complaints[row["category"]] += row["visits"]

    patients = query_one(
        "SELECT count(DISTINCT patient_key) AS n FROM analytics.events "
        "WHERE event_type = 'visit_recorded' AND event_time >= %s",
        (first_day,),
    )
    frequency = query(
        "WITH per AS (SELECT patient_key, count(*) AS n FROM analytics.events "
        "WHERE event_type = 'visit_recorded' AND event_time >= %s GROUP BY 1) "
        "SELECT CASE WHEN n >= 4 THEN '4+' ELSE n::text END AS visits, count(*) AS patients "
        "FROM per GROUP BY 1 ORDER BY 1",
        (first_day,),
    )
    pending = query_one(
        "SELECT count(*) FILTER (WHERE due_date < current_date) AS overdue, "
        "count(*) FILTER (WHERE due_date = current_date) AS due_today, "
        "count(*) FILTER (WHERE due_date > current_date) AS upcoming "
        "FROM followups WHERE status = 'pending'"
    )
    overdue = query(
        "SELECT f.id, f.due_date, p.id AS patient_id, p.patient_code, p.name, p.phone, current_date - f.due_date AS days_overdue "
        "FROM followups f JOIN patients p ON p.id = f.patient_id "
        "WHERE f.status = 'pending' AND f.due_date < current_date ORDER BY f.due_date DESC LIMIT 8"
    )
    recent_feedback = query(
        "SELECT fb.rating, fb.comment, fb.created_at, p.name, p.patient_code FROM feedback fb "
        "JOIN patients p ON p.id = fb.patient_id ORDER BY fb.created_at DESC LIMIT 5"
    )
    last = query_one("SELECT max(received_at) AS at, count(*) AS total FROM analytics.events")
    built = query_one("SELECT max(built_at) AS at FROM analytics.daily_stats")
    today_totals = totals[today]
    return {
        "days": days,
        "today": {
            "visits": today_totals["visits"],
            "new": today_totals["new_patients"],
            "returning": today_totals["visits"] - today_totals["new_patients"],
        },
        "period": {"visits": sums["visits"], "new": sums["new_patients"], "patients": patients["n"]},
        "daily": daily,
        "daily_categories": [{"day": d, "category": c, "visits": n} for (d, c), n in by_day_category.items()],
        "peak": [{"dow": d, "hour": h, "visits": n} for (d, h), n in peak.items()],
        "complaints": [{"category": c, "visits": n} for c, n in complaints.most_common()],
        "frequency": frequency,
        "followups": {
            "created": sums["followups_created"],
            "completed": sums["followups_completed"],
            "on_time": sums["followups_on_time"],
            **pending,
        },
        "overdue": overdue,
        "appointments": {"booked": sums["appointments"], "online": sums["online_consultations"]},
        "feedback": {
            "count": sums["feedback_count"],
            "average": round(sums["rating_total"] / sums["feedback_count"], 1) if sums["feedback_count"] else None,
            "recent": recent_feedback,
        },
        "last_event_at": last["at"],
        "total_events": last["total"],
        "stats_built_at": built["at"],
    }
