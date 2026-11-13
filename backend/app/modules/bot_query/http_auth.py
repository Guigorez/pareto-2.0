"""Clerk access-token verification for the Streamable HTTP MCP endpoint."""

from __future__ import annotations

import jwt
from mcp.server.auth.provider import AccessToken, TokenVerifier

READ_SCOPE = "pareto:read"
WRITE_SCOPE = "pareto:write"


class ClerkReadTokenVerifier(TokenVerifier):
    """Accept only signed, unexpired Clerk JWTs carrying the bot-query scope."""

    def __init__(self, resource_url: str, expected_client_id: str):
        self.resource_url = resource_url.rstrip("/")
        self.expected_client_id = expected_client_id

    async def verify_token(self, token: str) -> AccessToken | None:
        # Reuse the key resolver and issuer configured for CompanyMiddleware.
        from app.core.auth_middleware import CLERK_ISSUER, _get_signing_key_resilient

        try:
            signing_key = _get_signing_key_resilient(token)
            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256"],
                issuer=CLERK_ISSUER,
                options={
                    "verify_aud": False,
                    "verify_iss": True,
                    "require": ["exp", "iss", "sub"],
                },
                leeway=0,
            )
            subject = claims.get("sub")
            client_id = claims.get("client_id")
            scope_claim = claims.get("scope")
            scopes = scope_claim.split() if isinstance(scope_claim, str) else (
                scope_claim if isinstance(scope_claim, list) else []
            )
            if (
                claims.get("iss") != CLERK_ISSUER
                or not isinstance(subject, str)
                or not subject
                or not isinstance(client_id, str)
                or not client_id
                or client_id != self.expected_client_id
                or READ_SCOPE not in scopes
            ):
                return None

            # Public Clerk OAuth applications cannot set a static audience_uri and may
            # omit `aud` or emit `aud=client_id` unless RFC 8707 `resource` is sent.
            aud = claims.get("aud")
            if aud is not None:
                allowed = {self.resource_url, self.expected_client_id}
                aud_matches = (
                    isinstance(aud, str) and aud.rstrip("/") in allowed
                ) or (
                    isinstance(aud, list)
                    and any(isinstance(item, str) and item.rstrip("/") in allowed for item in aud)
                )
                if not aud_matches:
                    return None

            return AccessToken(
                token=token,
                client_id=client_id,
                subject=subject,
                scopes=[str(scope) for scope in scopes],
                expires_at=int(claims["exp"]),
                resource=self.resource_url,
                claims={"iss": CLERK_ISSUER},
            )
        except Exception:
            # Do not log JWTs or verifier exceptions; both can contain sensitive data.
            return None


class ExplicitCompanySlugMiddleware:
    """Compatibility wrapper; company selection now happens per-tool or automatically."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        await self.app(scope, receive, send)
