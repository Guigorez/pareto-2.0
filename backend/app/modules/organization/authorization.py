"""Deterministic capability resolution for organization access.

This module is intentionally free of database and FastAPI dependencies. It
keeps the security decision testable in isolation and gives the API layer a
single place to explain why a capability was granted.
"""

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable, Optional


ACCESS_SCOPES = ("own", "team", "company", "global")
_SCOPE_RANK = {scope: index for index, scope in enumerate(ACCESS_SCOPES)}


def _utc(value: Optional[datetime]) -> Optional[datetime]:
    """Normalize aware and legacy-naive timestamps to comparable UTC values."""

    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


@dataclass(frozen=True)
class CapabilityGrant:
    """One reason a user may perform a capability."""

    key: str
    scope: str = "company"
    source_type: str = "unknown"
    source_id: Optional[str] = None
    source_name: Optional[str] = None
    team_id: Optional[str] = None
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None

    def __post_init__(self) -> None:
        if self.scope not in ACCESS_SCOPES:
            raise ValueError(f"Invalid access scope: {self.scope}")

    def is_active(self, at: datetime) -> bool:
        moment = _utc(at)
        assert moment is not None
        starts = _utc(self.starts_at)
        ends = _utc(self.ends_at)
        return (starts is None or moment >= starts) and (ends is None or moment < ends)


@dataclass(frozen=True)
class AccessMatch:
    """A successful authorization decision with its provenance."""

    grant: CapabilityGrant

    def explain(self) -> dict[str, Optional[str]]:
        return {
            "capability": self.grant.key,
            "scope": self.grant.scope,
            "source_type": self.grant.source_type,
            "source_id": self.grant.source_id,
            "source_name": self.grant.source_name,
            "team_id": self.grant.team_id,
        }


class EffectiveAccess:
    """Resolved immutable view of a user's currently active capabilities."""

    def __init__(
        self,
        user_id: str,
        company_id: int,
        grants: Iterable[CapabilityGrant] = (),
        *,
        team_ids: Iterable[str] = (),
        evaluated_at: Optional[datetime] = None,
    ) -> None:
        self.user_id = str(user_id)
        self.company_id = company_id
        self.evaluated_at = evaluated_at or datetime.now(timezone.utc)
        self.team_ids = frozenset(str(team_id) for team_id in team_ids)
        self.grants = tuple(grants)

    @property
    def capability_keys(self) -> frozenset[str]:
        return frozenset(grant.key for grant in self.grants)

    def _scope_matches(
        self,
        grant: CapabilityGrant,
        *,
        target_scope: str,
        target_team_id: Optional[str],
        target_owner_id: Optional[str],
    ) -> bool:
        if target_scope not in ACCESS_SCOPES:
            raise ValueError(f"Invalid target scope: {target_scope}")

        # A wider grant can cover a narrower resource, never the reverse.
        if _SCOPE_RANK[grant.scope] < _SCOPE_RANK[target_scope]:
            return False

        if grant.scope == "team":
            return bool(target_team_id and grant.team_id == str(target_team_id))
        if grant.scope == "own":
            return bool(target_owner_id and str(target_owner_id) == self.user_id)
        return True

    def match(
        self,
        capability: str,
        *,
        target_scope: str = "company",
        target_team_id: Optional[str] = None,
        target_owner_id: Optional[str] = None,
        at: Optional[datetime] = None,
    ) -> Optional[AccessMatch]:
        moment = at or self.evaluated_at
        candidates = (
            grant
            for grant in self.grants
            if grant.key == capability
            and grant.is_active(moment)
            and self._scope_matches(
                grant,
                target_scope=target_scope,
                target_team_id=target_team_id,
                target_owner_id=target_owner_id,
            )
        )
        # Prefer the narrowest matching grant so the explanation reflects the
        # most specific assignment when several sources grant the same key.
        match = min(candidates, key=lambda item: _SCOPE_RANK[item.scope], default=None)
        return AccessMatch(match) if match else None

    def allows(self, capability: str, **target: Optional[str]) -> bool:
        return self.match(capability, **target) is not None

    def explain(self, capability: str, **target: Optional[str]) -> Optional[dict[str, Optional[str]]]:
        match = self.match(capability, **target)
        return match.explain() if match else None


def combine_grants(*grant_groups: Iterable[CapabilityGrant]) -> tuple[CapabilityGrant, ...]:
    """Deduplicate identical grants while preserving source explanations."""

    result: list[CapabilityGrant] = []
    seen: set[CapabilityGrant] = set()
    for group in grant_groups:
        for grant in group:
            if grant not in seen:
                seen.add(grant)
                result.append(grant)
    return tuple(result)
