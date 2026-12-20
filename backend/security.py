import os
import datetime
import bcrypt
import jwt
from fastapi import Depends, Header, HTTPException
from db import query_one

SECRET = os.getenv("JWT_SECRET", "eparchi-dev-secret")


def hash_password(password):
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def check_password(password, password_hash):
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def make_token(user):
    payload = {
        "sub": str(user["id"]),
        "role": user["role"],
        "exp": datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8),
    }
    return jwt.encode(payload, SECRET, algorithm="HS256")


def current_user(authorization: str = Header(default="")):
    token = authorization.removeprefix("Bearer ").strip()
    try:
        data = jwt.decode(token, SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Please sign in again")
    user = query_one("SELECT id, username, full_name, role, patient_id, active FROM users WHERE id = %s", (int(data["sub"]),))
    if not user or not user["active"]:
        raise HTTPException(401, "Please sign in again")
    return user


def require(*roles):
    def checker(user=Depends(current_user)):
        if user["role"] not in roles:
            raise HTTPException(403, "You do not have access to this page")
        return user
    return checker
