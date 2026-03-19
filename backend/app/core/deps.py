from typing import Any, Dict

from fastapi import Depends, HTTPException, Request, status

# Usuário de desenvolvimento fixo (usado quando Better Auth foi removido)
_DEV_USER: Dict[str, Any] = {
    "id": "dev_user_fixed_id",
    "email": "dev@animoshop.com.br",
    "name": "Desenvolvedor",
    "role": "admin",
}


async def get_current_user(request: Request) -> Dict[str, Any]:
    """
    Obtém o usuário atual do request.state (populado pelo CompanyMiddleware).
    Fallback: retorna usuário de desenvolvimento fixo se não definido.
    """
    user = getattr(request.state, "user", None)
    if not user:
        # Fallback para desenvolvimento — o middleware deve preencher,
        # mas em caso de edge case (ex: rotas de startup) usamos o dev user.
        return _DEV_USER
    return user


async def get_current_active_user(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    Verifica se o usuário está ativo.
    """
    if current_user.get("banned"):
        raise HTTPException(status_code=400, detail="Usuário inativo")
    return current_user


async def get_current_active_superuser(
    current_user: Dict[str, Any] = Depends(get_current_active_user),
) -> Dict[str, Any]:
    """
    Verifica se o usuário tem role de administrador.
    """
    if current_user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Privilégios insuficientes. Apenas administradores.",
        )
    return current_user
