import os
import json
import uuid
import hashlib
import datetime
from confluent_kafka import Producer

BOOTSTRAP = os.getenv("KAFKA_BOOTSTRAP", "localhost:9092")
TOPIC = "clinic-events"
SALT = os.getenv("PSEUDO_SALT", "eparchi-salt")

_producer = None


def patient_key(patient_id):
    return hashlib.sha256(f"{SALT}:{patient_id}".encode()).hexdigest()[:16]


def get_producer():
    global _producer
    if _producer is None:
        _producer = Producer({
            "bootstrap.servers": BOOTSTRAP,
            "message.timeout.ms": 10000,
            "queue.buffering.max.messages": 500000,
        })
    return _producer


def make_event(event_type, patient_id, payload, event_time=None):
    when = event_time or datetime.datetime.now(datetime.timezone.utc)
    return {
        "event_id": str(uuid.uuid4()),
        "event_type": event_type,
        "event_time": when.isoformat(),
        "patient_key": patient_key(patient_id),
        "payload": payload,
    }


def send(event):
    producer = get_producer()
    while True:
        try:
            producer.produce(TOPIC, key=event["patient_key"], value=json.dumps(event, default=str))
            producer.poll(0)
            return
        except BufferError:
            producer.poll(0.5)


def publish(events):
    try:
        for event in events:
            send(event)
        get_producer().flush(5)
    except Exception as error:
        print("Kafka publish failed:", error, flush=True)
