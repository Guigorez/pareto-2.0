from fastapi import Request, HTTPException, status, Depends
from typing import Any, Dict, Optional

async def get_current_user(request: Request) -> Dict[str, Any]:
    """
    Obtém o usuário atual do request.state (populado pelo BetterAuthMiddleware).
    """
    user = getattr(request.state, "user", None)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Não autenticado ou sessão expirada",
        )
    return user

async def get_current_active_user(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    Verifica se o usuário está ativo.
    """
    # Better Auth 'banned' field ou similar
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
            detail="Privilégios insuficientes. Apenas administradores."
        )
    return current_user
