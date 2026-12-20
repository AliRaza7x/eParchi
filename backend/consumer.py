import json
import time
from confluent_kafka import Consumer
from confluent_kafka.admin import AdminClient, NewTopic
from db import get_conn
from events import BOOTSTRAP, TOPIC

INSERT_SQL = (
    "INSERT INTO analytics.events (event_id, event_type, event_time, patient_key, payload) "
    "VALUES (%s, %s, %s, %s, %s) ON CONFLICT (event_id) DO NOTHING"
)


def ensure_topic():
    admin = AdminClient({"bootstrap.servers": BOOTSTRAP})
    for _ in range(30):
        try:
            if TOPIC in admin.list_topics(timeout=5).topics:
                return
            admin.create_topics([NewTopic(TOPIC, num_partitions=3, replication_factor=1)])[TOPIC].result()
            return
        except Exception as error:
            if "TOPIC_ALREADY_EXISTS" in str(error):
                return
            print("Waiting for Kafka...", error, flush=True)
            time.sleep(3)


def main():
    ensure_topic()
    consumer = Consumer({
        "bootstrap.servers": BOOTSTRAP,
        "group.id": "analytics-writer",
        "auto.offset.reset": "earliest",
        "enable.auto.commit": False,
    })
    consumer.subscribe([TOPIC])
    print(f"Consumer listening on topic '{TOPIC}'", flush=True)
    total = 0
    while True:
        messages = consumer.consume(num_messages=1000, timeout=1.0)
        rows = []
        for message in messages:
            if message.error():
                print("Kafka error:", message.error(), flush=True)
                continue
            event = json.loads(message.value())
            rows.append((
                event["event_id"],
                event["event_type"],
                event["event_time"],
                event["patient_key"],
                json.dumps(event["payload"]),
            ))
        if not rows:
            continue
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.executemany(INSERT_SQL, rows)
        consumer.commit(asynchronous=False)
        total += len(rows)
        kinds = {}
        for row in rows:
            kinds[row[1]] = kinds.get(row[1], 0) + 1
        summary = ", ".join(f"{k}: {v}" for k, v in kinds.items())
        print(f"Stored {len(rows)} event(s) [{summary}] | total this run: {total}", flush=True)


if __name__ == "__main__":
    main()
