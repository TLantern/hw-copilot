from pydantic import BaseModel
import os

class Settings(BaseModel):
    api_host: str = os.getenv("API_HOST", "0.0.0.0")
    api_port: int = int(os.getenv("API_PORT", 8000))
    debug: bool = os.getenv("API_DEBUG", "true").lower() == "true"

    # Canvas
    canvas_base: str = os.getenv("CANVAS_BASE", "")
    canvas_pat: str | None = os.getenv("CANVAS_PAT")
    canvas_client_id: str | None = os.getenv("CANVAS_CLIENT_ID")
    canvas_client_secret: str | None = os.getenv("CANVAS_CLIENT_SECRET")
    canvas_redirect_uri: str = os.getenv("CANVAS_REDIRECT_URI", "http://localhost:8000/callback/canvas")

    # DB
    database_url: str = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./data.db")

settings = Settings()
