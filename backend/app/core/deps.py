from typing import Any, Dict

from fastapi import Depends, HTTPException, Request, status

from app.core.dependencies import get_current_user as _authoritative_get_current_user


def get_current_user(request: Request) -> Dict[str, Any]:
    """
    Obtém o usuário atual do request.state de forma autoritativa.
    Lança HTTPException 401 caso não autenticado.
    """
    return _authoritative_get_current_user(request)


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
    if not current_user.get("is_superuser") and current_user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Privilégios insuficientes. Apenas administradores.",
        )
    return current_user
