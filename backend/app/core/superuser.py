"""Explicit administrator identity used during the RBAC transition.

The legacy ``roles`` table is still required by a few compatibility routes,
but a row such as ``Administrador`` must not silently turn every account into
an unrestricted superuser.  The transition therefore keeps the emergency
administrator list explicit and auditable.
"""

from __future__ import annotations


EXPLICIT_SUPERUSER_EMAILS = frozenset(
    {
        "guilherme.andrade@animoshop.com.br",
        "caio.nunes@animoshop.com.br",
    }
)


def is_explicit_superuser_email(email: str | None) -> bool:
    """Return whether an identity is allowed to use the admin bypass."""

    return bool(email and email.strip().lower() in EXPLICIT_SUPERUSER_EMAILS)
