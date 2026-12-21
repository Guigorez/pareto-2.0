"""In-memory presence manager for real-time online user tracking.

Tracks active user sessions across organizations/tenants, automatically
transitions users to 'away' after 50 seconds of idle/background throttling,
expires inactive sessions after 120 seconds, and supports multiple browser
tabs/sessions per user.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from app.core.time import utcnow


DEFAULT_PRESENCE_TTL_SECONDS = 120
DEFAULT_AWAY_TIMEOUT_SECONDS = 50


@dataclass
class PresenceSession:
    session_id: str
    company_id: int
    company_slug: str | None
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

    def effective_status(
        self,
        now: datetime,
        sessions: list[PresenceSession] | None = None,
    ) -> str:
        """User is 'online' if any session was seen recently and status is 'online'.

        If all sessions are older than AWAY_TIMEOUT or marked 'away', user is 'away'.
        """
        candidates = sessions if sessions is not None else list(self.sessions.values())
        for session in candidates:
            time_diff = (now - session.last_seen).total_seconds()
            if session.status == "online" and time_diff <= DEFAULT_AWAY_TIMEOUT_SECONDS:
                return "online"
        return "away"

    def most_recent_seen(self) -> datetime:
        if not self.sessions:
            return utcnow()
        return max(s.last_seen for s in self.sessions.values())

    def most_recent_company(self) -> tuple[int | None, str | None]:
        if not self.sessions:
            return None, None
        latest = max(self.sessions.values(), key=lambda s: s.last_seen)
        return latest.company_id, latest.company_slug

    def to_dict(
        self,
        now: datetime | None = None,
        *,
        company_id: int | None = None,
    ) -> dict[str, Any]:
        if now is None:
            now = utcnow()
        sessions = list(self.sessions.values())
        if company_id is not None:
            sessions = [session for session in sessions if session.company_id == company_id]

        if sessions:
            last_seen = max(session.last_seen for session in sessions)
            latest = max(sessions, key=lambda session: session.last_seen)
            comp_id, comp_slug = latest.company_id, latest.company_slug
        else:
            last_seen = utcnow()
            comp_id, comp_slug = None, None

        return {
            "id": self.user_id,
            "name": self.name,
            "nickname": self.nickname,
            "email": self.email,
            "avatar_base64": self.avatar_base64,
            "status": self.effective_status(now, sessions),
            "company_id": comp_id,
            "company_slug": comp_slug,
            "last_seen": last_seen.isoformat(),
        }


class PresenceManager:
    """Thread- and coroutine-safe in-memory presence tracking."""

    def __init__(self, *, ttl_seconds: int = DEFAULT_PRESENCE_TTL_SECONDS) -> None:
        self._ttl = timedelta(seconds=ttl_seconds)
        self._lock = asyncio.Lock()
        # Mapping: user_id -> UserPresence
        self._users: dict[str, UserPresence] = {}

    def _prune_expired(self, now: datetime) -> None:
        """Remove sessions that have not reported a heartbeat within TTL."""
        users_to_delete: list[str] = []
        for user_id, user_pres in self._users.items():
            expired = [
                s_id
                for s_id, sess in user_pres.sessions.items()
                if now - sess.last_seen > self._ttl
            ]
            for s_id in expired:
                user_pres.sessions.pop(s_id, None)

            if not user_pres.sessions:
                users_to_delete.append(user_id)

        for u_id in users_to_delete:
            self._users.pop(u_id, None)

    async def heartbeat(
        self,
        *,
        company_id: int,
        company_slug: str | None,
        user_id: str,
        session_id: str,
        user_info: dict[str, Any],
        status: str = "online",
    ) -> list[dict[str, Any]]:
        """Record or refresh presence for a user session and return all active users."""
        now = utcnow()
        clean_status = "away" if status == "away" else "online"

        async with self._lock:
            self._prune_expired(now)

            if user_id not in self._users:
                self._users[user_id] = UserPresence(
                    user_id=user_id,
                    name=user_info.get("name") or "Usuário",
                    nickname=user_info.get("nickname"),
                    email=user_info.get("email") or "",
                    avatar_base64=user_info.get("avatar_base64") or user_info.get("image"),
                )
            else:
                user_pres = self._users[user_id]
                # Keep metadata fresh
                if user_info.get("name") and user_pres.name in ("Usuário", ""):
                    user_pres.name = user_info["name"]
                if user_info.get("nickname"):
                    user_pres.nickname = user_info["nickname"]
                if user_info.get("avatar_base64"):
                    user_pres.avatar_base64 = user_info["avatar_base64"]
                elif user_info.get("image") and not user_pres.avatar_base64:
                    user_pres.avatar_base64 = user_info["image"]
                if user_info.get("email") and not user_pres.email:
                    user_pres.email = user_info["email"]

            user_pres = self._users[user_id]
            user_pres.sessions[session_id] = PresenceSession(
                session_id=session_id,
                company_id=company_id,
                company_slug=company_slug,
                last_seen=now,
                status=clean_status,
            )

            # Return only users present in the requesting company, sorted by
            # status (online first) and name.
            return self._active_users_for_company(now, company_id)

    async def leave(
        self,
        *,
        user_id: str,
        session_id: str | None = None,
    ) -> None:
        """Remove a specific session or entire user from presence."""
        async with self._lock:
            if user_id not in self._users:
                return

            user_pres = self._users[user_id]
            if session_id:
                user_pres.sessions.pop(session_id, None)
                if not user_pres.sessions:
                    self._users.pop(user_id, None)
            else:
                self._users.pop(user_id, None)

    def _active_users_for_company(
        self,
        now: datetime,
        company_id: int | None,
    ) -> list[dict[str, Any]]:
        active: list[dict[str, Any]] = []
        for user_pres in self._users.values():
            if company_id is not None and not any(
                session.company_id == company_id
                for session in user_pres.sessions.values()
            ):
                continue
            active.append(user_pres.to_dict(now, company_id=company_id))
        active.sort(key=lambda x: (x["status"] != "online", (x["name"] or "").lower()))
        return active

    async def get_active_users(
        self,
        *,
        company_id: int | None = None,
    ) -> list[dict[str, Any]]:
        """Return list of active users, scoped to company when provided."""
        now = utcnow()
        async with self._lock:
            self._prune_expired(now)
            return self._active_users_for_company(now, company_id)

    async def reset(self) -> None:
        """Reset all presence states (for testing)."""
        async with self._lock:
            self._users.clear()


presence_manager = PresenceManager()
