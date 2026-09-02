
import sys
import os
import asyncio

# Add the project root to the python path
sys.path.append(os.getcwd())

from sqlalchemy import select
from app.core.database import async_session_factory
from app.modules.auth.models import Role, RolePermission

# Define the Source of Truth for Permissions (Matches route-map.json)
# Format: "Module / Context"
ALL_PERMISSIONS = [
    "Vendas / Pedidos",
    "Vendas / Metas",
    "Estoque / Geral",
    "Compras / Pedidos",
    "Financeiro / Lançamentos",
    "Tarefas / Board",
    "Configurações / Usuários",
    "Sistema / Auditoria",
    "Sistema / Observabilidade",
]

# Define Default Roles and their Access
DEFAULT_ROLES = [
    {
        "name": "Admin",
        "description": "Acesso total ao sistema",
        "permissions": ["*"] # Wildcard for all
    },
    {
        "name": "Financeiro",
        "description": "Gestão financeira e de compras",
        "permissions": [
            "Financeiro / Lançamentos",
            "Compras / Pedidos",
            "Vendas / Pedidos" # Needs to see sales to reconcile
        ]
    },
    {
        "name": "Vendas",
        "description": "Gestão comercial e metas",
        "permissions": [
            "Vendas / Pedidos",
            "Vendas / Metas",
            "Estoque / Geral" # Needs to see stock
        ]
    },
    {
        "name": "Estoque",
        "description": "Gestão de inventário e compras",
        "permissions": [
            "Estoque / Geral",
            "Compras / Pedidos"
        ]
    },
    {
        "name": "Operacional",
        "description": "Acesso focado em execução de tarefas",
        "permissions": [
            "Tarefas / Board"
        ]
    }
]

async def seed_roles():
    async with async_session_factory() as session:
        print("Seeding roles and micro-permissions safely...")

        # Upsert only the roles and permissions owned by this seed. Existing
        # custom roles, assignments, and permissions are intentionally kept.
        for role_data in DEFAULT_ROLES:
            result = await session.execute(
                select(Role).where(Role.name == role_data["name"])
            )
            role = result.scalar_one_or_none()
            if role is None:
                role = Role(
                    name=role_data["name"],
                    description=role_data["description"],
                )
                session.add(role)
                await session.flush()
                print(f"   - Created role: {role.name}")
            else:
                role.description = role_data["description"]
                print(f"   - Updated role: {role.name}")

            if role_data["permissions"] == ["*"]:
                perms_to_add = ALL_PERMISSIONS
            else:
                perms_to_add = role_data["permissions"]

            for resource_name in perms_to_add:
                result = await session.execute(
                    select(RolePermission).where(
                        RolePermission.role_id == role.id,
                        RolePermission.resource == resource_name,
                    )
                )
                permissions = result.scalars().all()
                if not permissions:
                    session.add(
                        RolePermission(
                            role_id=role.id,
                            resource=resource_name,
                            can_view=True,
                            can_edit=True,
                            can_delete=True,
                        )
                    )
                else:
                    for permission in permissions:
                        permission.can_view = True
                        permission.can_edit = True
                        permission.can_delete = True

        await session.commit()
        print("Seeding complete. Default roles and permissions are up to date.")

if __name__ == "__main__":
    asyncio.run(seed_roles())
