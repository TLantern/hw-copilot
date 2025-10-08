import asyncio
from ..canvas.client import CanvasClient
from ..config import settings

async def run_ingest_once():
    client = CanvasClient(user_key="ten", pat=settings.canvas_pat or None)
    courses = await client.get_all("/courses", {"enrollment_state": "active", "per_page": 100})
    for c in courses:
        _ = await client.get_all(f"/courses/{c['id']}/assignments", {"per_page": 100})

if __name__ == "__main__":
    asyncio.run(run_ingest_once())
