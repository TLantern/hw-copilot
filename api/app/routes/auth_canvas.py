from fastapi import APIRouter, HTTPException
from fastapi.responses import RedirectResponse
from ..config import settings
from ..canvas.oauth import OAuthStore

router = APIRouter()

@router.get("/connect/canvas")
async def connect_canvas():
    # Only enable OAuth if client credentials are provided
    if not settings.canvas_client_id or not settings.canvas_client_secret:
        raise HTTPException(
            status_code=400, 
            detail="OAuth not configured. Use PAT mode by setting CANVAS_PAT in your .env file"
        )
    
    url = (f"{settings.canvas_base}/login/oauth2/auth?client_id={settings.canvas_client_id}"
           f"&response_type=code&redirect_uri={settings.canvas_redirect_uri}"
           f"&scope=url:GET|/api/v1/courses url:GET|/api/v1/courses/:id/assignments url:GET|/api/v1/users/self"
           f"&state=ten")
    return RedirectResponse(url)
