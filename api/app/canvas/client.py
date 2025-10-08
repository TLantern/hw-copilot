import httpx, asyncio
from typing import Any, Tuple
from .pagination import parse_link_header
from .rate_limit import backoff
from ..config import settings
from .oauth import refresh_token, OAuthStore

class CanvasClient:
    def __init__(self, user_key: str, pat: str | None = None):
        self.user_key = user_key
        self.pat = pat

    async def _auth_header(self) -> dict[str, str]:
        if self.pat:
            return {"Authorization": f"Bearer {self.pat}"}
        token = await refresh_token(self.user_key)
        return {"Authorization": f"Bearer {token}"}

    async def get_all(self, path: str, params: dict | None = None) -> list[dict]:
        url = f"/api/v1{path}"
        items: list[dict] = []
        attempt = 0
        while True:
            headers = await self._auth_header()
            async with httpx.AsyncClient(base_url=settings.canvas_base, timeout=30) as c:
                r = await c.get(url, headers=headers, params=params or {})
            if r.status_code in (403, 429, 500, 502, 503):
                attempt += 1
                await backoff(attempt)
                continue
            r.raise_for_status()
            items.extend(r.json())
            links = parse_link_header(r.headers.get("Link"))
            if "next" in links:
                url = links["next"].replace(settings.canvas_base, "")
                params = None  # already encoded in link
            else:
                break
        return items
