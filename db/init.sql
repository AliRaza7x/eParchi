CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE patients (
    id SERIAL PRIMARY KEY,
    patient_code TEXT GENERATED ALWAYS AS ('P-' || lpad(id::text, greatest(4, length(id::text)), '0')) STORED,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    age INT NOT NULL CHECK (age BETWEEN 0 AND 120),
    gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX patients_name_trgm ON patients USING gin (name gin_trgm_ops);
CREATE INDEX patients_phone_digits ON patients ((regexp_replace(phone, '\D', '', 'g')));

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('doctor', 'staff', 'admin', 'patient')),
    patient_id INT UNIQUE REFERENCES patients(id),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE visits (
    id SERIAL PRIMARY KEY,
    patient_id INT NOT NULL REFERENCES patients(id),
    visit_datetime TIMESTAMPTZ NOT NULL DEFAULT now(),
    complaint_category TEXT NOT NULL,
    diagnosis TEXT,
    prescription TEXT,
    notes TEXT,
    recorded_by INT REFERENCES users(id)
);

CREATE INDEX visits_patient ON visits (patient_id, visit_datetime DESC);

CREATE TABLE followups (
    id SERIAL PRIMARY KEY,
    visit_id INT NOT NULL REFERENCES visits(id),
    patient_id INT NOT NULL REFERENCES patients(id),
    due_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
    completed_visit_id INT REFERENCES visits(id),
    completed_on DATE,
    cancel_reason TEXT
);

CREATE INDEX followups_pending ON followups (status, due_date);
CREATE INDEX followups_patient ON followups (patient_id);

CREATE TABLE appointments (
    id SERIAL PRIMARY KEY,
    patient_id INT NOT NULL REFERENCES patients(id),
    appointment_date DATE NOT NULL,
    appointment_time TIME NOT NULL,
    kind TEXT NOT NULL DEFAULT 'clinic' CHECK (kind IN ('clinic', 'online')),
    reason TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'confirmed', 'completed', 'cancelled')),
    meeting_link TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX appointments_one_per_slot ON appointments (appointment_date, appointment_time) WHERE status <> 'cancelled';
CREATE INDEX appointments_patient ON appointments (patient_id);

CREATE TABLE feedback (
    id SERIAL PRIMARY KEY,
    patient_id INT NOT NULL REFERENCES patients(id),
    visit_id INT UNIQUE NOT NULL REFERENCES visits(id),
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE faqs (
    id SERIAL PRIMARY KEY,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO faqs (question, answer) VALUES
('What are the clinic timings?', 'Morning 9 am to 2 pm and evening 5 pm to 9 pm, Monday to Saturday. The clinic is closed on Sundays.'),
('How do I book an appointment?', 'Sign in to the patient portal, open Appointments and pick a free time slot. You can cancel it from the same page.'),
('How does an online consultation work?', 'Book an appointment and choose Online. The clinic will confirm it and add a video call link, which appears in your portal.'),
('Can I see my prescriptions?', 'Yes. Every visit in your portal shows the diagnosis and prescription. The doctor''s private notes are not shown.'),
('I forgot my password. What should I do?', 'Ask the receptionist at the clinic to reset it for you.');

CREATE TABLE audit_log (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id),
    action TEXT NOT NULL,
    patient_id INT REFERENCES patients(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX audit_log_time ON audit_log (created_at DESC);

CREATE SCHEMA analytics;

CREATE TABLE analytics.events (
    event_id UUID PRIMARY KEY,
    event_type TEXT NOT NULL,
    event_time TIMESTAMPTZ NOT NULL,
    patient_key TEXT NOT NULL,
    payload JSONB NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX events_type_time ON analytics.events (event_type, event_time);
CREATE INDEX events_time ON analytics.events (event_time);

CREATE TABLE analytics.daily_stats (
    day DATE PRIMARY KEY,
    visits INT NOT NULL,
    new_patients INT NOT NULL,
    followups_created INT NOT NULL,
    followups_completed INT NOT NULL,
    followups_on_time INT NOT NULL,
    appointments INT NOT NULL,
    online_consultations INT NOT NULL,
    feedback_count INT NOT NULL,
    rating_total INT NOT NULL,
    built_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE analytics.daily_visits (
    day DATE NOT NULL,
    hour INT NOT NULL,
    category TEXT NOT NULL,
    visits INT NOT NULL,
    PRIMARY KEY (day, hour, category)
);
