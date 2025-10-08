from fastapi import FastAPI
from .db import init_db
from .routes import health, auth_canvas, me, courses, assignments

app = FastAPI(title="HW Helper API")

app.include_router(health.router, tags=["health"])
app.include_router(auth_canvas.router, tags=["auth"])
app.include_router(me.router, prefix="/api", tags=["me"])
app.include_router(courses.router, prefix="/api", tags=["courses"])
app.include_router(assignments.router, prefix="/api", tags=["assignments"])

@app.on_event("startup")
async def on_startup():
    await init_db()
