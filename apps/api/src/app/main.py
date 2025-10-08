from fastapi import FastAPI
from .db import engine, Base
from .routes import ingest, review, export, assignment_results, ocr, media, canvas

def create_app():
    app = FastAPI(title="HW Copilot API", version="0.1.0")
    app.include_router(ingest.router)
    app.include_router(review.router)
    app.include_router(export.router)
    app.include_router(assignment_results.router)
    app.include_router(ocr.router)
    app.include_router(media.router)
    app.include_router(canvas.router, prefix="/api")

    @app.get("/health")
    def health():
        return {"ok": True}

    @app.get("/")
    def root():
        return {"name": "hw-copilot", "status": "running"}

    return app

app = create_app()

# Create tables on startup (simple dev mode)
Base.metadata.create_all(bind=engine)
