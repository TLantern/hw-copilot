import time, httpx, os
from ..config import settings

TOKEN_URL = "/login/oauth2/token"
AUTH_URL = "/login/oauth2/auth"

class OAuthStore:
    """Replace with a real DB-backed store. Here: in-memory for demo."""
    tokens: dict[str, dict] = {}

    @classmethod
    def get(cls, user_key: str) -> dict | None:
        return cls.tokens.get(user_key)

    @classmethod
    def set(cls, user_key: str, bundle: dict):
        cls.tokens[user_key] = bundle

async def refresh_token(user_key: str) -> str:
    tb = OAuthStore.get(user_key)
    if not tb:
        raise RuntimeError("No token bundle")
    if tb["expires_at"] - time.time() > 120:
        return tb["access_token"]
    async with httpx.AsyncClient(base_url=settings.canvas_base, timeout=30) as c:
        r = await c.post(TOKEN_URL, data={
            "grant_type": "refresh_token",
            "refresh_token": tb["refresh_token"],
            "client_id": settings.canvas_client_id,
            "client_secret": settings.canvas_client_secret,
            "redirect_uri": settings.canvas_redirect_uri,
        })
        r.raise_for_status()
        body = r.json()
        tb.update({
            "access_token": body["access_token"],
            "refresh_token": body.get("refresh_token", tb["refresh_token"]),
            "expires_at": time.time() + body.get("expires_in", 3600),
        })
        OAuthStore.set(user_key, tb)
        return tb["access_token"]
