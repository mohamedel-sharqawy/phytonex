"""Accounts, sessions, roles and signed file URLs. Standard library only."""
import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, Header

from . import database
from .errors import AppError

ROLES = ("farmer", "engineer", "researcher")

# Who each role may send messages to (matches the rules shown in the UI).
CAN_MESSAGE = {
    "farmer": {"engineer"},
    "engineer": {"farmer", "researcher"},
    "researcher": {"farmer", "engineer"},
}

SECRET = os.getenv("PHYTONEX_SECRET") or secrets.token_hex(32)
SESSION_DAYS = 30
URL_TTL_SECONDS = 3600
ONLINE_WINDOW = timedelta(minutes=5)


# ---------- passwords and sessions ----------

def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000)
    return f"{salt}${digest.hex()}"


def check_password(password: str, stored: str) -> bool:
    salt, _, digest = stored.partition("$")
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000)
    return hmac.compare_digest(candidate.hex(), digest)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def start_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    database.insert_session(_token_hash(token), user_id, expires.isoformat())
    return token


def end_session(token: str) -> None:
    database.delete_session(_token_hash(token))


def _bearer(authorization: Optional[str]) -> str:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise AppError(401, "UNAUTHORIZED", "Login required")
    return token


def current_token(authorization: Optional[str] = Header(None)) -> str:
    return _bearer(authorization)


def current_user(token: str = Depends(current_token)) -> dict:
    user = database.get_user_by_session(_token_hash(token))
    if user is None or user["expires_at"] < datetime.now(timezone.utc).isoformat():
        raise AppError(401, "UNAUTHORIZED", "Session expired, please log in again")
    database.touch_user(user["id"])
    return user


def require_role(*allowed: str):
    def dep(user: dict = Depends(current_user)) -> dict:
        if user["active_role"] not in allowed:
            raise AppError(403, "FORBIDDEN", f"This action needs the {' or '.join(allowed)} profile")
        return user
    return dep


def is_online(last_seen: Optional[str]) -> bool:
    if not last_seen:
        return False
    return datetime.now(timezone.utc) - datetime.fromisoformat(last_seen) < ONLINE_WINDOW


# ---------- signed URLs (so <img src> works without a header) ----------

def _signature(path: str, exp: int) -> str:
    return hmac.new(SECRET.encode(), f"{path}|{exp}".encode(), hashlib.sha256).hexdigest()[:32]


def sign_path(path: Optional[str], ttl: int = URL_TTL_SECONDS) -> Optional[str]:
    """Return `path` with an expiry and signature. Only the API hands these out,
    and only to users who are allowed to see the file."""
    if not path:
        return None
    # exp is rounded to 10-minute steps so the same link is reused (browsers can cache the image)
    exp = int(time.time()) // 600 * 600 + ttl
    return f"{path}?exp={exp}&sig={_signature(path, exp)}"


def verify_signature(path: str, exp: Optional[int], sig: Optional[str]) -> bool:
    if exp is None or not sig or exp < time.time():
        return False
    return hmac.compare_digest(_signature(path, exp), sig)
