"""Assign the legacy read-only role during the authorization transition.

The frontend navigation still consumes the legacy ``role_permissions`` list,
while mutations are already governed by organization capabilities.  A member
with ``user.role_id = NULL`` therefore has valid operational capabilities but
sees an empty menu.  This command restores only the read-only navigation
baseline for explicitly selected members.

The command is dry-run by default, refuses to replace an existing role and
records every applied assignment in the shared audit table.
"""

from __future__ import annotations

import argparse
import asyncio
import json
from dataclasses import dataclass

from sqlalchemy import text

from app.core.database import async_session_factory, register_sqlmodel_metadata
from app.core.superuser import is_explicit_superuser_email
from app.core.time import utcnow


@dataclass(frozen=True)
class Member:
    user_id: str
    email: str
    name: str | None
    role_id: int | None


async def _company_id(db, slug: str) -> int:
    result = await db.execute(
        text("SELECT id FROM companies WHERE slug = :slug AND is_active = TRUE"),
        {"slug": slug},
    )
    company_id = result.scalar_one_or_none()
    if company_id is None:
        raise ValueError(f"Empresa ativa não encontrada: {slug}")
    return int(company_id)


async def _member(db, *, company_id: int, email: str) -> Member | None:
    result = await db.execute(
        text(
            """
            SELECT u.id, u.email, u.name, u.role_id
            FROM "user" AS u
            JOIN user_companies AS uc ON uc.user_id = u.id
            WHERE uc.company_id = :company_id
              AND lower(u.email) = :email
            """
        ),
        {"company_id": company_id, "email": email.strip().lower()},
    )
    row = result.one_or_none()
    return Member(*row) if row else None


async def _read_only_role_id(db, role_name: str) -> int:
    result = await db.execute(
        text("SELECT id FROM roles WHERE lower(name) = lower(:role_name)"),
        {"role_name": role_name.strip()},
    )
    role_id = result.scalar_one_or_none()
    if role_id is None:
        raise ValueError(f"Perfil legado somente leitura não encontrado: {role_name}")

    write_permission_count = await db.scalar(
        text(
            """
            SELECT count(*)
            FROM role_permissions
            WHERE role_id = :role_id
              AND (can_edit = TRUE OR can_delete = TRUE)
            """
        ),
        {"role_id": role_id},
    )
    if write_permission_count:
        raise ValueError(
            f"O perfil {role_name!r} possui permissões de escrita e não é seguro."
        )
    return int(role_id)


async def _record_audit_event(
    db,
    *,
    company_id: int,
    actor: Member,
    subject: Member,
    role_id: int,
    company_slug: str,
) -> None:
    occurred_at = utcnow()
    await db.execute(
        text(
            """
            INSERT INTO audit_events (
                occurred_at, company_id, actor_type, actor_id,
                actor_name_snapshot, action, entity_type, entity_id,
                entity_label_snapshot, outcome, changes_json, metadata_json,
                source_client, created_at
            ) VALUES (
                :occurred_at, :company_id, 'user', :actor_id,
                :actor_name, 'legacy_read_access.assigned',
                'member', :entity_id, :entity_label,
                'success', :changes_json, :metadata_json, 'script', :created_at
            )
            """
        ),
        {
            "occurred_at": occurred_at,
            "company_id": company_id,
            "actor_id": actor.user_id,
            "actor_name": actor.name,
            "entity_id": subject.user_id,
            "entity_label": subject.email,
            "changes_json": json.dumps(
                {"role_id": {"before": None, "after": role_id}},
                ensure_ascii=False,
            ),
            "metadata_json": json.dumps(
                {
                    "source": "ensure_legacy_read_access",
                    "company_slug": company_slug,
                    "reason": "navigation_compatibility",
                },
                ensure_ascii=False,
            ),
            "created_at": occurred_at,
        },
    )


async def ensure_read_access(
    *,
    company_slug: str,
    admin_email: str,
    member_emails: list[str],
    role_name: str,
    apply: bool,
) -> int:
    register_sqlmodel_metadata()
    async with async_session_factory() as db:
        company_id = await _company_id(db, company_slug)
        admin_email = admin_email.strip().lower()
        actor = await _member(db, company_id=company_id, email=admin_email)
        if actor is None or not is_explicit_superuser_email(admin_email):
            raise ValueError(
                "O administrador informado precisa pertencer à empresa e estar "
                "na lista explícita de superusuários."
            )

        role_id = await _read_only_role_id(db, role_name)
        changes = 0
        seen: set[str] = set()

        for raw_email in member_emails:
            email = raw_email.strip().lower()
            if not email or email in seen:
                continue
            seen.add(email)

            subject = await _member(db, company_id=company_id, email=email)
            if subject is None:
                raise ValueError(f"Membro não encontrado na empresa: {email}")
            if subject.role_id == role_id:
                print(f"{subject.email}: perfil somente leitura já atribuído")
                continue
            if subject.role_id is not None:
                raise ValueError(
                    f"{subject.email}: role_id={subject.role_id}; "
                    "o comando não substitui perfis existentes"
                )

            changes += 1
            print(f"{subject.email}: role_id NULL -> {role_id} ({role_name})")
            if not apply:
                continue

            now = utcnow()
            await db.execute(
                text(
                    'UPDATE "user" SET role_id = :role_id, "updatedAt" = :updated_at '
                    "WHERE id = :user_id AND role_id IS NULL"
                ),
                {
                    "role_id": role_id,
                    "updated_at": now,
                    "user_id": subject.user_id,
                },
            )
            await _record_audit_event(
                db,
                company_id=company_id,
                actor=actor,
                subject=subject,
                role_id=role_id,
                company_slug=company_slug,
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
        "--member-email",
        action="append",
        required=True,
        dest="member_emails",
        help="e-mail do membro; repita a opção para mais de uma pessoa",
    )
    parser.add_argument("--role-name", default="Visualização")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="aplica e audita; sem esta opção apenas exibe a simulação",
    )
    return parser


if __name__ == "__main__":
    arguments = _parser().parse_args()
    count = asyncio.run(
        ensure_read_access(
            company_slug=arguments.company_slug,
            admin_email=arguments.admin_email,
            member_emails=arguments.member_emails,
            role_name=arguments.role_name,
            apply=arguments.apply,
        )
    )
    mode = "aplicada(s)" if arguments.apply else "encontrada(s) na simulação"
    print(f"{count} atribuição(ões) {mode}")
