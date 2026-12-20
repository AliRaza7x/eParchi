import sys
import datetime
from db import get_conn, query, query_one

TOTALS_SQL = """
SELECT
    count(*) FILTER (WHERE event_type = 'visit_recorded') AS visits,
    count(*) FILTER (WHERE event_type = 'visit_recorded' AND payload->>'is_new' = 'true') AS new_patients,
    count(*) FILTER (WHERE event_type = 'followup_created') AS followups_created,
    count(*) FILTER (WHERE event_type = 'followup_completed') AS followups_completed,
    count(*) FILTER (WHERE event_type = 'followup_completed' AND payload->>'on_time' = 'true') AS followups_on_time,
    count(*) FILTER (WHERE event_type = 'appointment_booked') AS appointments,
    count(*) FILTER (WHERE event_type = 'appointment_booked' AND payload->>'kind' = 'online') AS online_consultations,
    count(*) FILTER (WHERE event_type = 'feedback_submitted') AS feedback_count,
    coalesce(sum((payload->>'rating')::int) FILTER (WHERE event_type = 'feedback_submitted'), 0) AS rating_total
FROM analytics.events
WHERE event_time >= %(day)s::date AND event_time < %(day)s::date + 1
"""

VISITS_SQL = """
SELECT extract(hour FROM event_time)::int AS hour, payload->>'complaint_category' AS category, count(*) AS visits
FROM analytics.events
WHERE event_type = 'visit_recorded' AND event_time >= %(day)s::date AND event_time < %(day)s::date + 1
GROUP BY 1, 2
"""


def summarise(day):
    totals = query_one(TOTALS_SQL, {"day": day})
    visits = query(VISITS_SQL, {"day": day})
    return totals, visits


def save_day(day):
    totals, visits = summarise(day)
    with get_conn() as conn:
        conn.execute("DELETE FROM analytics.daily_stats WHERE day = %s", (day,))
        conn.execute("DELETE FROM analytics.daily_visits WHERE day = %s", (day,))
        conn.execute(
            "INSERT INTO analytics.daily_stats (day, visits, new_patients, followups_created, followups_completed, "
            "followups_on_time, appointments, online_consultations, feedback_count, rating_total) "
            "VALUES (%(day)s, %(visits)s, %(new_patients)s, %(followups_created)s, %(followups_completed)s, "
            "%(followups_on_time)s, %(appointments)s, %(online_consultations)s, %(feedback_count)s, %(rating_total)s)",
            {"day": day, **totals},
        )
        for row in visits:
            conn.execute(
                "INSERT INTO analytics.daily_visits (day, hour, category, visits) VALUES (%s, %s, %s, %s)",
                (day, row["hour"], row["category"], row["visits"]),
            )


def days_to_build(rebuild=False):
    if rebuild:
        sql = "SELECT DISTINCT event_time::date AS day FROM analytics.events WHERE event_time < current_date"
    else:
        sql = (
            "SELECT DISTINCT event_time::date AS day FROM analytics.events WHERE event_time < current_date "
            "EXCEPT SELECT day FROM analytics.daily_stats"
        )
    days = {row["day"] for row in query(sql)}
    days.add(datetime.date.today() - datetime.timedelta(days=1))
    return sorted(days)


def refresh(rebuild=False):
    days = days_to_build(rebuild)
    for day in days:
        save_day(day)
    print(f"Daily statistics built for {len(days)} day(s)", flush=True)
    return len(days)


if __name__ == "__main__":
    refresh(rebuild="--rebuild" in sys.argv)
