
import sys
import os
import asyncio

# Add the project root to the python path
sys.path.append(os.getcwd())

from sqlalchemy import select
from app.core.database import async_session_factory
from app.modules.auth.models import Role, RolePermission
from app.modules.config.router import get_database_schema  # Just to ensure DB is connected

# Define the Source of Truth for Permissions (Matches route-map.json)
# Format: "Module / Context"
ALL_PERMISSIONS = [
    "Vendas / Pedidos",
    "Vendas / Metas",
    "Estoque / Geral",
    "Compras / Pedidos",
    "Financeiro / Lançamentos",
    "Tarefas / Board",
    "Configurações / Usuários"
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
        print("🌱 Seeding Roles and Micro-Permissions...")
        
        # 1. Wipe existing roles (Cascade deletes permissions)
        # Note: Users with these roles will have role_id set to NULL if configured, 
        # or we might need to handle them. For now, we assume dev env reset.
        print("   - Cleaning up old roles...")
        existing_roles = await session.execute(select(Role))
        for role in existing_roles.scalars().all():
            await session.delete(role)
        
        await session.commit()

        # 2. Create new Roles
        for role_data in DEFAULT_ROLES:
            print(f"   - Creating Role: {role_data['name']}")
            role = Role(
                name=role_data['name'],
                description=role_data['description']
            )
            session.add(role)
            await session.flush() # Flush to get ID
            
            # 3. Add Permissions
            perms_to_add = []
            if role_data["permissions"] == ["*"]:
                # Admin gets everything
                perms_to_add = ALL_PERMISSIONS
            else:
                perms_to_add = role_data["permissions"]
            
            for resource_name in perms_to_add:
                perm = RolePermission(
                    role_id=role.id,
                    resource=resource_name,
                    can_view=True,
                    can_edit=True, # Default to full access for now
                    can_delete=True
                )
                session.add(perm)
        
        await session.commit()
        print("✅ Seeding Complete! Roles updated.")

if __name__ == "__main__":
    asyncio.run(seed_roles())
