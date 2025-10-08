from fastapi import APIRouter, Request
from ..canvas.oauth import OAuthStore
from ..canvas.client import CanvasClient
from ..config import settings

router = APIRouter()

@router.get("/me/courses")
async def my_courses():
    client = CanvasClient(user_key="ten", pat=settings.canvas_pat or None)
    items = await client.get_all("/courses", {"enrollment_state": "active", "per_page": 100})
    return items
