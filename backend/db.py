import os
import psycopg
from psycopg.rows import dict_row

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://eparchi:eparchi@localhost:5433/eparchi")


def get_conn():
    return psycopg.connect(DATABASE_URL, row_factory=dict_row)


def query(sql, params=None):
    with get_conn() as conn:
        return conn.execute(sql, params).fetchall()


def query_one(sql, params=None):
    rows = query(sql, params)
    return rows[0] if rows else None
