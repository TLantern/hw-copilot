from fastapi import APIRouter
from ..canvas.client import CanvasClient
from ..config import settings

router = APIRouter()

@router.get("/assignments/upcoming")
async def upcoming():
    client = CanvasClient(user_key="ten", pat=settings.canvas_pat or None)
    # Example: use calendar events for the next 14 days
    items = await client.get_all("/calendar_events", {"per_page": 100})
    return items
