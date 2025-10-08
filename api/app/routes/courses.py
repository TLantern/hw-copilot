from fastapi import APIRouter
from ..canvas.client import CanvasClient
from ..config import settings

router = APIRouter()

@router.get("/courses/{course_id}/assignments")
async def course_assignments(course_id: int):
    client = CanvasClient(user_key="ten", pat=settings.canvas_pat or None)
    items = await client.get_all(f"/courses/{course_id}/assignments", {"per_page": 100})
    return items
