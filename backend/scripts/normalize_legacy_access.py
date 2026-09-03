"""Normalize legacy company administrator flags after the new resolver rollout.

The command is intentionally dry-run by default.  It only changes the
legacy compatibility columns for users in the selected company:

* ``user.role_id = 1`` becomes ``NULL`` for non-admin users;
* ``user_companies.role = 'admin'`` becomes ``'user'`` for non-admin users.

The new organization responsibilities, team authority and the explicit
superuser identity remain the source of authorization.  Every applied change
is recorded in the shared audit table in the same transaction.
"""

from __future__ import annotations

import argparse
import asyncio
from dataclasses import dataclass

from sqlalchemy import text

from app.core.database import async_session_factory
from app.modules.audit.service import record_audit_event
from app.core.superuser import is_explicit_superuser_email


@dataclass(frozen=True)
class LegacyUser:
    user_id: str
    email: str
    name: str | None
    role_id: int | None
    company_role: str | None


async def _company_id(db, slug: str) -> int:
    result = await db.execute(
        text("SELECT id FROM companies WHERE slug = :slug AND is_active = TRUE"),
        {"slug": slug},
    )
    company_id = result.scalar_one_or_none()
    if company_id is None:
        raise ValueError(f"Empresa ativa não encontrada: {slug}")
    return int(company_id)


async def _users(db, company_id: int) -> list[LegacyUser]:
    result = await db.execute(
        text(
            """
            SELECT u.id, u.email, u.name, u.role_id, uc.role
            FROM "user" AS u
            JOIN user_companies AS uc ON uc.user_id = u.id
            WHERE uc.company_id = :company_id
            ORDER BY lower(COALESCE(u.email, ''))
            """
        ),
        {"company_id": company_id},
    )
    return [LegacyUser(*row) for row in result.fetchall()]


async def normalize(*, company_slug: str, admin_email: str, apply: bool) -> int:
    async with async_session_factory() as db:
        company_id = await _company_id(db, company_slug)
        users = await _users(db, company_id)
        admin_email = admin_email.strip().lower()
        admin_users = [
            user
            for user in users
            if user.email and user.email.strip().lower() == admin_email
        ]
        if len(admin_users) != 1 or not is_explicit_superuser_email(admin_email):
            raise ValueError(
                "O administrador informado precisa existir uma única vez na "
                "empresa e estar na lista explícita de superusuários."
            )
        actor = admin_users[0]

        changes = 0
        for user in users:
            if user.user_id == actor.user_id:
                continue
            before: dict[str, object] = {}
            after: dict[str, object] = {}
            if user.role_id == 1:
                before["role_id"] = user.role_id
                after["role_id"] = None
            if (user.company_role or "").strip().lower() in {
                "admin",
                "administrator",
                "administrador",
            }:
                before["company_role"] = user.company_role
                after["company_role"] = "user"
            if not before:
                continue

            changes += 1
            print(
                f"{user.email}: "
                f"{before} -> {after}"
            )
            if not apply:
                continue

            if "role_id" in after:
                await db.execute(
                    text('UPDATE "user" SET role_id = NULL WHERE id = :user_id'),
                    {"user_id": user.user_id},
                )
            if "company_role" in after:
                await db.execute(
                    text(
                        "UPDATE user_companies SET role = 'user' "
                        "WHERE user_id = :user_id AND company_id = :company_id"
                    ),
                    {"user_id": user.user_id, "company_id": company_id},
                )
            record_audit_event(
                db,
                company_id=company_id,
                actor_type="user",
                actor_id=actor.user_id,
                actor_name_snapshot=actor.name,
                action="legacy_access.normalized",
                entity_type="member_company",
                entity_id=f"{user.user_id}:{company_id}",
                entity_label_snapshot=user.email,
                changes={"before": before, "after": after},
                metadata={"source": "normalize_legacy_access", "company_slug": company_slug},
            )

        if apply:
            await db.commit()
        else:
            await db.rollback()
        return changes


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--company-slug", default="novoon")
    parser.add_argument(
        "--admin-email",
        default="guilherme.andrade@animoshop.com.br",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="apply the changes; without this flag only a dry-run is performed",
    )
    return parser


if __name__ == "__main__":
    arguments = _parser().parse_args()
    count = asyncio.run(
        normalize(
            company_slug=arguments.company_slug,
            admin_email=arguments.admin_email,
            apply=arguments.apply,
        )
    )
    mode = "applied" if arguments.apply else "would apply"
    print(f"{mode} {count} legacy access change(s)")
