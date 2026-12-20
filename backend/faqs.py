from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from db import get_conn, query
from security import current_user, require

router = APIRouter()


class FaqIn(BaseModel):
    question: str
    answer: str


def clean(data: FaqIn):
    question, answer = data.question.strip(), data.answer.strip()
    if len(question) < 5 or len(answer) < 5:
        raise HTTPException(400, "Write both a question and an answer")
    return question, answer


@router.get("/api/faqs")
def list_faqs(user=Depends(current_user)):
    return query("SELECT * FROM faqs ORDER BY id")


@router.post("/api/faqs")
def add_faq(data: FaqIn, user=Depends(require("doctor", "admin"))):
    with get_conn() as conn:
        return conn.execute(
            "INSERT INTO faqs (question, answer) VALUES (%s, %s) RETURNING *", clean(data)
        ).fetchone()


@router.put("/api/faqs/{faq_id}")
def edit_faq(faq_id: int, data: FaqIn, user=Depends(require("doctor", "admin"))):
    with get_conn() as conn:
        row = conn.execute(
            "UPDATE faqs SET question = %s, answer = %s WHERE id = %s RETURNING *", (*clean(data), faq_id)
        ).fetchone()
    if not row:
        raise HTTPException(404, "Question not found")
    return row


@router.delete("/api/faqs/{faq_id}")
def delete_faq(faq_id: int, user=Depends(require("doctor", "admin"))):
    with get_conn() as conn:
        row = conn.execute("DELETE FROM faqs WHERE id = %s RETURNING id", (faq_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Question not found")
    return {"ok": True}
