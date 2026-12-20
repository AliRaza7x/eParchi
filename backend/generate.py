import sys
import time
import random
import datetime
from zoneinfo import ZoneInfo
from db import get_conn, query, query_one
from events import make_event, send, get_producer

TZ = ZoneInfo("Asia/Karachi")
FIRST_MALE = ["Ali", "Ahmed", "Usman", "Bilal", "Hamza", "Imran", "Kashif", "Faisal", "Tariq", "Rizwan", "Asad", "Zain", "Omar", "Saad", "Hassan", "Junaid", "Adeel", "Waqas", "Shahid", "Nadeem"]
FIRST_FEMALE = ["Ayesha", "Fatima", "Hira", "Sana", "Zainab", "Maryam", "Saima", "Nadia", "Kiran", "Amna", "Sadia", "Rabia", "Mehwish", "Iqra", "Sara", "Bushra", "Hina", "Asma", "Noor", "Anum"]
LAST = ["Khan", "Ahmed", "Ali", "Qureshi", "Siddiqui", "Raza", "Hussain", "Shah", "Malik", "Butt", "Chaudhry", "Sheikh", "Javed", "Iqbal", "Mirza", "Abbasi", "Baig", "Farooq", "Akhtar", "Aziz"]
CATEGORIES = ["Respiratory", "Fever", "Digestive", "Skin", "Pain", "Other"]
CATEGORY_WEIGHTS = [32, 24, 18, 10, 8, 8]
DIAGNOSES = {
    "Respiratory": ["Acute bronchitis", "Common cold", "Sore throat", "Seasonal allergy"],
    "Fever": ["Viral fever", "Typhoid (suspected)", "Dengue (suspected)", "Flu"],
    "Digestive": ["Gastritis", "Food poisoning", "Acid reflux", "Diarrhoea"],
    "Skin": ["Contact dermatitis", "Fungal infection", "Acne", "Eczema"],
    "Pain": ["Back pain", "Migraine", "Joint pain", "Muscle strain"],
    "Other": ["General check-up", "Blood pressure review", "Diabetes review", "Fatigue"],
}
COMMENTS = [
    "", "", "", "Doctor listened carefully", "Short waiting time", "Medicine worked well", "Very helpful staff",
    "Had to wait a long time", "Clear explanation of the treatment", "Online call was easy", "Clinic was clean",
]
REASONS = ["Fever", "Cough and flu", "Stomach pain", "Skin rash", "Back pain", "Check-up", "Blood pressure review"]
HOURS = [9, 10, 11, 12, 13, 17, 18, 19, 20]
HOUR_WEIGHTS = [6, 8, 8, 6, 3, 9, 14, 16, 12]


def random_visit_time(days_back):
    while True:
        day = datetime.date.today() - datetime.timedelta(days=random.randint(0, days_back))
        if day.weekday() != 6:
            break
    hour = random.choices(HOURS, HOUR_WEIGHTS)[0]
    moment = datetime.datetime(day.year, day.month, day.day, hour, random.randint(0, 59), tzinfo=TZ)
    now = datetime.datetime.now(TZ)
    return moment if moment <= now else now - datetime.timedelta(minutes=random.randint(5, 600))


def main():
    total_visits = int(sys.argv[1]) if len(sys.argv) > 1 else 100000
    total_patients = max(1, total_visits // 5)
    print(f"Generating {total_patients} patients and {total_visits} visits...", flush=True)
    doctor = query_one("SELECT id FROM users WHERE role = 'doctor' ORDER BY id LIMIT 1")
    doctor_id = doctor["id"] if doctor else None
    start_patient = query_one("SELECT coalesce(max(id), 0) AS n FROM patients")["n"] + 1
    start_visit = query_one("SELECT coalesce(max(id), 0) AS n FROM visits")["n"] + 1
    start_followup = query_one("SELECT coalesce(max(id), 0) AS n FROM followups")["n"] + 1
    start_appointment = query_one("SELECT coalesce(max(id), 0) AS n FROM appointments")["n"] + 1
    start_events = query_one("SELECT count(*) AS n FROM analytics.events")["n"]

    visits = []
    for _ in range(total_visits):
        patient_id = start_patient + random.randint(0, total_patients - 1)
        visits.append((patient_id, random_visit_time(365)))
    visits.sort(key=lambda v: v[1])

    first_seen = {}
    for patient_id, when in visits:
        first_seen.setdefault(patient_id, when)
    for offset in range(total_patients):
        first_seen.setdefault(start_patient + offset, random_visit_time(365))

    patients = []
    for patient_id in range(start_patient, start_patient + total_patients):
        gender = random.choice(["Male", "Female"])
        first = random.choice(FIRST_MALE if gender == "Male" else FIRST_FEMALE)
        name = f"{first} {random.choice(LAST)}"
        phone = f"03{random.randint(0, 4)}{random.randint(0, 9)}-{random.randint(1000000, 9999999)}"
        patients.append((patient_id, name, phone, random.randint(2, 80), gender, first_seen[patient_id]))

    today = datetime.date.today()
    now = datetime.datetime.now(TZ)
    visit_rows, followup_rows, appointment_rows, feedback_rows, events = [], [], [], [], []
    seen = set()
    used_slots = set(
        (row["appointment_date"], row["appointment_time"].strftime("%H:%M"))
        for row in query("SELECT appointment_date, appointment_time FROM appointments WHERE status <> 'cancelled'")
    )

    def add_appointment(patient_id, day, slot, kind, status, booked_at):
        appointment_id = start_appointment + len(appointment_rows)
        link = "https://meet.google.com/eparchi-demo" if kind == "online" and status in ("confirmed", "completed") else None
        appointment_rows.append((appointment_id, patient_id, day, slot, kind, random.choice(REASONS), status, link, booked_at))
        used_slots.add((day, slot))
        events.append(make_event("appointment_booked", patient_id, {"appointment_id": appointment_id, "kind": kind, "date": day.isoformat()}, booked_at))
    for patient_id, _, _, age, gender, created in patients:
        events.append(make_event("patient_registered", patient_id, {"age": age, "gender": gender}, created))
    for index, (patient_id, when) in enumerate(visits):
        visit_id = start_visit + index
        category = random.choices(CATEGORIES, CATEGORY_WEIGHTS)[0]
        is_new = patient_id not in seen
        seen.add(patient_id)
        visit_rows.append((visit_id, patient_id, when, category, random.choice(DIAGNOSES[category]), "As discussed", "", doctor_id))
        events.append(make_event("visit_recorded", patient_id, {"visit_id": visit_id, "complaint_category": category, "is_new": is_new}, when))
        slot = f"{when.hour:02d}:{'30' if when.minute >= 30 else '00'}"
        if random.random() < 0.2 and (when.date(), slot) not in used_slots:
            kind = "online" if random.random() < 0.25 else "clinic"
            booked_at = when - datetime.timedelta(hours=random.randint(3, 72))
            add_appointment(patient_id, when.date(), slot, kind, "completed", booked_at)
        if random.random() < 0.15:
            rated_at = min(when + datetime.timedelta(hours=random.randint(1, 30)), now)
            rating = random.choices([1, 2, 3, 4, 5], [2, 3, 10, 35, 50])[0]
            feedback_rows.append((patient_id, visit_id, rating, random.choice(COMMENTS), rated_at))
            events.append(make_event("feedback_submitted", patient_id, {"visit_id": visit_id, "rating": rating}, rated_at))
        if random.random() < 0.3:
            followup_id = start_followup + len(followup_rows)
            due = when.date() + datetime.timedelta(days=random.choice([7, 14, 30]))
            status, completed_on = "pending", None
            if due < today - datetime.timedelta(days=30):
                status = random.choices(["completed", "cancelled"], [9, 1])[0]
            elif due < today:
                status = random.choices(["completed", "pending"], [8, 2])[0]
            if status == "completed":
                completed_on = due + datetime.timedelta(days=random.choice([-2, -1, 0, 0, 1, 3, 6]))
                completed_on = min(completed_on, today)
            followup_rows.append((followup_id, visit_id, patient_id, due, status, completed_on))
            events.append(make_event("followup_created", patient_id, {"followup_id": followup_id, "due_date": due.isoformat()}, when))
            if completed_on:
                done = datetime.datetime(completed_on.year, completed_on.month, completed_on.day, 18, 0, tzinfo=TZ)
                events.append(make_event("followup_completed", patient_id, {"followup_id": followup_id, "due_date": due.isoformat(), "on_time": completed_on <= due}, done))

    for days_ahead in range(1, 8):
        day = today + datetime.timedelta(days=days_ahead)
        if day.weekday() == 6:
            continue
        for slot in random.sample(["09:00", "10:00", "11:30", "17:00", "18:00", "18:30", "19:30", "20:00"], 4):
            if (day, slot) in used_slots:
                continue
            kind = "online" if random.random() < 0.3 else "clinic"
            status = random.choice(["booked", "confirmed"])
            booked_at = now - datetime.timedelta(minutes=random.randint(30, 2000))
            add_appointment(start_patient + random.randint(0, total_patients - 1), day, slot, kind, status, booked_at)

    print("Writing to PostgreSQL...", flush=True)
    with get_conn() as conn:
        with conn.cursor() as cur:
            with cur.copy("COPY patients (id, name, phone, age, gender, created_at) FROM STDIN") as copy:
                for row in patients:
                    copy.write_row(row)
            with cur.copy("COPY visits (id, patient_id, visit_datetime, complaint_category, diagnosis, prescription, notes, recorded_by) FROM STDIN") as copy:
                for row in visit_rows:
                    copy.write_row(row)
            with cur.copy("COPY followups (id, visit_id, patient_id, due_date, status, completed_on) FROM STDIN") as copy:
                for row in followup_rows:
                    copy.write_row(row)
            with cur.copy("COPY appointments (id, patient_id, appointment_date, appointment_time, kind, reason, status, meeting_link, created_at) FROM STDIN") as copy:
                for row in appointment_rows:
                    copy.write_row(row)
            with cur.copy("COPY feedback (patient_id, visit_id, rating, comment, created_at) FROM STDIN") as copy:
                for row in feedback_rows:
                    copy.write_row(row)
            cur.execute("SELECT setval('patients_id_seq', (SELECT max(id) FROM patients))")
            cur.execute("SELECT setval('visits_id_seq', (SELECT max(id) FROM visits))")
            cur.execute("SELECT setval('followups_id_seq', (SELECT max(id) FROM followups))")
            cur.execute("SELECT setval('appointments_id_seq', (SELECT max(id) FROM appointments))")

    print(f"Sending {len(events)} events to Kafka...", flush=True)
    started = time.time()
    for index, event in enumerate(events, 1):
        send(event)
        if index % 20000 == 0:
            print(f"  sent {index}/{len(events)}", flush=True)
    get_producer().flush(60)
    sent_seconds = time.time() - started

    print("Waiting for the consumer to store every event...", flush=True)
    target = start_events + len(events)
    stored = 0
    for _ in range(300):
        stored = query_one("SELECT count(*) AS n FROM analytics.events")["n"]
        if stored >= target:
            break
        time.sleep(1)
    stored_seconds = time.time() - started

    print(f"Done: {len(patients)} patients, {len(visit_rows)} visits, {len(followup_rows)} follow-ups, {len(appointment_rows)} appointments, {len(feedback_rows)} feedback, {len(events)} events.", flush=True)
    print(f"Sent to Kafka in {sent_seconds:.1f} s. All events stored after {stored_seconds:.1f} s ({stored - start_events} stored).", flush=True)


if __name__ == "__main__":
    main()
