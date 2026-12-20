<p align="center">
  <img src="frontend/public/favicon.svg" width="72" alt="eParchi logo" />
</p>

<h1 align="center">eParchi</h1>
<p align="center"><b>Clinic Intelligence &amp; Patient History System</b><br/>
Every patient's parchi, never lost again.</p>

---

Small independent clinics still keep patient records on paper slips (*parchis*). When a patient returns months later, the old slip is often lost, the history is gone, and nobody knows who was due for a follow-up.

**eParchi** gives every patient one searchable digital profile, records every visit, tracks follow-ups automatically, gives patients their own portal for appointments, online consultations and feedback, and streams every action through a **Big Data pipeline** (Kafka → Python → PostgreSQL → Airflow) into a live, interactive analytics dashboard.

> Built for the course *Big Data Fundamentals & Analytics* at Karachi School of Business & Leadership (KSBL).

**[Watch the demo video](docs/eParchi-demo.mp4)** (9 minutes) · **[Read the research paper](docs/eParchi-research-paper.pdf)**

![Patient visits and complaint mix](docs/dashboard-visits.png)
![Peak hours and visit frequency](docs/dashboard-peak-hours.png)

> All patients in the screenshots, video and test data are made up. No real patient data was used.

## Features

**Clinic app**
- Login with four roles (Admin, Doctor, Staff, Patient); passwords stored as bcrypt hashes
- Automatic sign-out after 15 minutes without activity
- Audit log: the admin sees who viewed or changed which patient record, and when
- Admin user management: add users, change roles, deactivate, reset passwords
- Patient registration with auto-generated IDs (`P-0001`), duplicate warnings and input validation
- Search by partial name, phone number or Patient ID
- Visit recording (complaint category, diagnosis, prescription, private note) with full history
- Follow-up tracking: set in days or by date; Upcoming / Due today / Overdue lists; auto-completed on the next visit
- Appointments page for staff and doctors: today / upcoming / past, confirm, mark done or cancel
- Online consultations: the clinic confirms with a video call link (Google Meet, Zoom or WhatsApp)
- FAQs that doctors and the admin can add, edit and delete

**Patient portal**
- Patients sign in with their Patient ID (e.g. `P-0001`) once the clinic gives them portal access
- See their own visits, prescriptions and next follow-up (the doctor's private notes are never shown)
- Book a clinic visit or an online consultation in a free 30-minute slot, up to 30 days ahead, and cancel it
- Rate each visit from 1 to 5 stars with an optional comment
- Read the clinic's FAQs

**Data pipeline and analytics**
- Every registration, visit, follow-up, appointment and feedback is published as a **Kafka event** with a pseudonymous patient key (no names or phone numbers)
- **Idempotent Python consumer** writes events to a separate `analytics` schema
- **Apache Airflow** runs every night at 00:05 and turns yesterday's events into daily statistics (`analytics.daily_stats`, `analytics.daily_visits`)
- **Synthetic data generator** loads 100,000+ visits through the pipeline to prove scale
- **Interactive dashboard**:
  - today's patients, visits per day, new vs returning, visit frequency
  - peak-hours heatmap, complaint mix, follow-up completion, overdue list
  - appointments, online consultations, average rating and latest feedback
  - past days come from Airflow's daily statistics, today is calculated live
  - hover tooltips, click-to-drill into a day, and filtering by complaint

## Architecture

```
React (Vite) ──/api──► FastAPI ──► PostgreSQL (patients, visits, follow-ups, appointments, feedback, FAQs, users)
                          │
                          └─ publishes events ─► Kafka "clinic-events" ◄── generate.py
                                                    │
                                                    ▼
                                         Python consumer (idempotent)
                                                    │
                                                    ▼
                                    PostgreSQL analytics.events
                                                    │
                                     Airflow, every night
                                                    ▼
                          analytics.daily_stats + today's live figures ──► Dashboard
```

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, plain CSS (Outfit + DM Sans) |
| Backend | Python 3.12, FastAPI, psycopg 3 (plain SQL), bcrypt, PyJWT |
| Streaming | Apache Kafka 3.8 (KRaft, no Zookeeper), confluent-kafka |
| Database | PostgreSQL 16 (operational + `analytics` schema, pg_trgm) |
| Scheduling | Apache Airflow 2.10 |
| Infrastructure | Docker Compose, nginx, Kafka UI |

## Getting started

**Requirements:** [Docker Desktop](https://www.docker.com/products/docker-desktop/)

```bash
git clone https://github.com/AliRaza7x/eParchi.git
cd eParchi
docker compose up -d --build
```

On Windows you can double-click `start.bat` instead.

| Service | URL |
|---|---|
| eParchi app | http://localhost:8080 |
| Kafka UI | http://localhost:8081 |
| API docs (Swagger) | http://localhost:8000/docs |
| Airflow | http://localhost:8082 (`admin` / `admin123`) |
| PostgreSQL | `localhost:5433`, db/user/password `eparchi` |

**Demo accounts** (created automatically on first start):

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Doctor | `doctor` | `doctor123` |
| Staff | `staff` | `staff123` |

**Patients:** open a patient's profile as staff or doctor, click **Give portal access** and choose a password. The patient then signs in with their Patient ID (for example `P-0001`) and that password.

> Change these before using eParchi with real patient data.

### Load synthetic data

```bash
docker compose run --rm backend python -u generate.py 100000
docker compose run --rm backend python -u stats.py --rebuild
```

The first command creates about 20,000 patients, 100,000 visits, 30,000 follow-ups, 5,000 appointments and 15,000 feedback ratings, and pushes about 196,000 events through Kafka. The second builds the daily statistics for the whole year at once (after that, Airflow adds one day every night). On Windows, `generate-data.bat` runs both.

### Stop / reset

```bash
docker compose down
```

```bash
docker compose down -v
```

The first command stops everything and keeps your data. The second deletes all data.

## Project structure

```
eParchi/
├── docs/                     research paper, demo video, screenshots
├── docker-compose.yml        PostgreSQL, Kafka, Kafka UI, backend, consumer, Airflow, frontend
├── db/init.sql               schema: users, patients, visits, followups, appointments, feedback,
│                             faqs, audit_log, analytics.events, analytics.daily_stats
├── airflow/dags/             clinic_daily_stats.py (nightly job)
├── backend/
│   ├── main.py               REST API (auth, users, patients, visits, follow-ups, dashboard)
│   ├── portal.py             patient portal API (record, booking, feedback)
│   ├── appointments.py       time slots and the clinic's appointment list
│   ├── faqs.py               FAQs
│   ├── audit.py              audit log
│   ├── stats.py              daily statistics (used by Airflow and the dashboard)
│   ├── db.py                 database helpers
│   ├── security.py           password hashing, JWT, role checks
│   ├── events.py             event builder + Kafka producer
│   ├── consumer.py           Kafka → analytics.events (idempotent)
│   └── generate.py           synthetic data generator
└── frontend/
    ├── src/pages/            Login, Dashboard, Patients, PatientProfile, Followups, Appointments,
    │                         Faqs, Users, Audit, MyRecord, MyAppointments
    ├── src/components/       Layout, Logo
    ├── src/motion.jsx        count-up and scroll-reveal animations
    └── src/styles.css        design system
```

## API overview

| Method | Endpoint | Roles |
|---|---|---|
| POST | `/api/auth/login` | public |
| GET / POST / PATCH | `/api/users` | admin |
| GET / POST | `/api/patients` | doctor, staff |
| GET | `/api/patients/{id}` | doctor, staff |
| POST | `/api/patients/{id}/visits` | doctor, staff |
| GET | `/api/followups` | doctor, staff |
| POST | `/api/followups/{id}/cancel` | doctor, staff |
| GET | `/api/dashboard?days=30` | doctor, admin |
| GET | `/api/dashboard/day?date=YYYY-MM-DD` | doctor, admin |
| POST | `/api/patients/{id}/portal` | doctor, staff |
| GET / PATCH | `/api/appointments` | doctor, staff |
| GET | `/api/faqs` | everyone signed in |
| POST / PUT / DELETE | `/api/faqs` | doctor, admin |
| GET | `/api/audit` | admin |
| GET | `/api/portal/me`, `/api/portal/appointments`, `/api/portal/slots` | patient |
| POST | `/api/portal/appointments`, `/api/portal/appointments/{id}/cancel`, `/api/portal/feedback` | patient |

## Privacy

- Analytics events never contain names or phone numbers, only a salted SHA-256 `patient_key`.
- Doctors' private notes stay in the operational database and are never streamed.
- Follow-up flags and analytics are administrative aids, not medical advice.

## Roadmap

- [x] Patient registration, search and history
- [x] Visit recording and follow-up tracking
- [x] Role-based access and user management
- [x] Kafka event streaming and analytics store
- [x] 100k synthetic data generator
- [x] Interactive analytics dashboard
- [x] Apache Airflow nightly aggregation job
- [x] Session timeout and audit log
- [x] Patient portal (profile, visit records, feedback)
- [x] Appointment booking with time slots
- [x] Online consultation (video links)
- [x] FAQs and patient feedback analytics

## Future work

### Clinics with more than one branch

eParchi currently works for one clinic at one location. Each installation numbers its patients from `P-0001`, so two branches with separate databases could both have a patient called Ali with the same ID, even though they are different people.

Our plan is **one shared cloud database for the whole clinic**, instead of a separate database for each branch:

- **One patient ID across all branches.** Ali at Branch A and Ali at Branch B get different IDs. If it is the same Ali visiting both branches, he keeps one ID and one history. Staff confirm this with the phone number and age, because a name alone is not enough.
- **A `branch_id` on visits, follow-ups, appointments and staff accounts.** Every record shows where it happened, and each branch has its own appointment slots.
- **Access by branch.** Staff see the work of their own branch, and the owner can see all branches.
- **A `branch_id` in every Kafka event.** The dashboard can then show one branch, compare branches or show the total. More partitions and consumers can be added as the data grows.
- **Support for weak internet.** A branch could save to a small local database and sync with the cloud when the connection returns. Local IDs would need a branch code, for example `KHI-P-0001`, so that they never clash.

### Other improvements

- [ ] Trial in a real clinic, with permission and feedback from doctors and staff
- [ ] SMS / WhatsApp reminders for follow-ups and appointments
- [ ] Urdu version
- [ ] Better matching of misspelt patient names
- [ ] Keep unsent events in the database and send them again if Kafka is down
- [ ] Cloud deployment with HTTPS, private passwords and automatic backups
- [ ] Account lockout after repeated wrong passwords

## Team

- Ali Raza
- Sheikh Muhammad Abdullah

BSCS · Karachi School of Business & Leadership
