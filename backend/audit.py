from fastapi import APIRouter, Depends
from db import get_conn, query
from security import require

router = APIRouter()


def log(user, action, patient_id=None):
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO audit_log (user_id, action, patient_id) VALUES (%s, %s, %s)",
            (user["id"], action, patient_id),
        )


@router.get("/api/audit")
def audit_list(user=Depends(require("admin"))):
    return query(
        "SELECT a.id, a.created_at, a.action, u.full_name AS user_name, u.role, "
        "p.id AS patient_id, p.patient_code, p.name AS patient_name "
        "FROM audit_log a JOIN users u ON u.id = a.user_id "
        "LEFT JOIN patients p ON p.id = a.patient_id "
        "ORDER BY a.created_at DESC LIMIT 300"
    )
