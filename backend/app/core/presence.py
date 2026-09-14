"""In-memory presence manager for real-time online user tracking.

Tracks active user sessions per company/tenant, automatically expires inactive
sessions after a configurable TTL, and supports multiple browser tabs/sessions
per user.
"""

from __future__ import annotations

import asyncio
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from app.core.time import utcnow


DEFAULT_PRESENCE_TTL_SECONDS = 45


@dataclass
class PresenceSession:
    session_id: str
    last_seen: datetime
    status: str = "online"  # "online" | "away"


@dataclass
class UserPresence:
    user_id: str
    name: str
    nickname: str | None
    email: str
    avatar_base64: str | None
    sessions: dict[str, PresenceSession] = field(default_factory=dict)

    def effective_status(self) -> str:
        """User is 'online' if any session is 'online', otherwise 'away'."""
        for session in self.sessions.values():
            if session.status == "online":
                return "online"
        return "away"

    def most_recent_seen(self) -> datetime:
        if not self.sessions:
            return utcnow()
        return max(s.last_seen for s in self.sessions.values())

    def to_dict(self) -> dict[str, Any]:
        last_seen = self.most_recent_seen()
        return {
            "id": self.user_id,
            "name": self.name,
            "nickname": self.nickname,
            "email": self.email,
            "avatar_base64": self.avatar_base64,
            "status": self.effective_status(),
            "last_seen": last_seen.isoformat(),
        }


class PresenceManager:
    """Thread- and coroutine-safe in-memory presence tracking per company."""

    def __init__(self, *, ttl_seconds: int = DEFAULT_PRESENCE_TTL_SECONDS) -> None:
        self._ttl = timedelta(seconds=ttl_seconds)
        self._lock = asyncio.Lock()
        # Mapping: company_id -> { user_id -> UserPresence }
        self._presence: dict[int, dict[str, UserPresence]] = defaultdict(dict)

    def _prune_expired_sessions(self, company_id: int, now: datetime) -> None:
        """Remove sessions that have not reported a heartbeat within TTL."""
        company_users = self._presence.get(company_id)
        if not company_users:
            return

        users_to_remove: list[str] = []
        for user_id, user_pres in company_users.items():
            expired_sessions = [
                s_id
                for s_id, sess in user_pres.sessions.items()
                if now - sess.last_seen > self._ttl
            ]
            for s_id in expired_sessions:
                user_pres.sessions.pop(s_id, None)

            if not user_pres.sessions:
                users_to_remove.append(user_id)

        for u_id in users_to_remove:
            company_users.pop(u_id, None)

        if not company_users:
            self._presence.pop(company_id, None)

    async def heartbeat(
        self,
        *,
        company_id: int,
        user_id: str,
        session_id: str,
        user_info: dict[str, Any],
        status: str = "online",
    ) -> list[dict[str, Any]]:
        """Record or refresh presence for a user session and return all active users."""
        now = utcnow()
        clean_status = "away" if status == "away" else "online"

        async with self._lock:
            self._prune_expired_sessions(company_id, now)

            company_users = self._presence[company_id]
            if user_id not in company_users:
                company_users[user_id] = UserPresence(
                    user_id=user_id,
                    name=user_info.get("name") or "Usuário",
                    nickname=user_info.get("nickname"),
                    email=user_info.get("email") or "",
                    avatar_base64=user_info.get("avatar_base64") or user_info.get("image"),
                )
            else:
                # Update metadata if newer values exist
                user_pres = company_users[user_id]
                if user_info.get("name") and user_pres.name in ("Usuário", ""):
                    user_pres.name = user_info["name"]
                if user_info.get("nickname") and not user_pres.nickname:
                    user_pres.nickname = user_info["nickname"]
                if user_info.get("avatar_base64"):
                    user_pres.avatar_base64 = user_info["avatar_base64"]
                elif user_info.get("image") and not user_pres.avatar_base64:
                    user_pres.avatar_base64 = user_info["image"]

            user_pres = company_users[user_id]
            user_pres.sessions[session_id] = PresenceSession(
                session_id=session_id,
                last_seen=now,
                status=clean_status,
            )

            # Return list of active users sorted by status and name
            active = [u.to_dict() for u in company_users.values()]
            active.sort(key=lambda x: (x["status"] != "online", (x["name"] or "").lower()))
            return active

    async def leave(
        self,
        *,
        company_id: int,
        user_id: str,
        session_id: str | None = None,
    ) -> None:
        """Remove a specific session or entire user from presence."""
        async with self._lock:
            company_users = self._presence.get(company_id)
            if not company_users or user_id not in company_users:
                return

            user_pres = company_users[user_id]
            if session_id:
                user_pres.sessions.pop(session_id, None)
                if not user_pres.sessions:
                    company_users.pop(user_id, None)
            else:
                company_users.pop(user_id, None)

            if not company_users:
                self._presence.pop(company_id, None)

    async def get_active_users(self, company_id: int) -> list[dict[str, Any]]:
        """Return list of active users for the given company without modifying state."""
        now = utcnow()
        async with self._lock:
            self._prune_expired_sessions(company_id, now)
            company_users = self._presence.get(company_id, {})
            active = [u.to_dict() for u in company_users.values()]
            active.sort(key=lambda x: (x["status"] != "online", (x["name"] or "").lower()))
            return active

    async def reset(self) -> None:
        """Reset all presence states (primarily for testing)."""
        async with self._lock:
            self._presence.clear()


presence_manager = PresenceManager()
