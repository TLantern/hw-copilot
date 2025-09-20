from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..schemas import IngestPayload
from .. import models
from ..db import get_db
from ..queue import q

router = APIRouter(prefix="", tags=["ingest"])

@router.post("/ingest")
def ingest(p: IngestPayload, db: Session = Depends(get_db)):
    a = models.Assignment(
        course_id=p.course_id, title=p.title, type=p.type,
        instructions=p.instructions, rubric=p.rubric, raw=p.raw, status="ingest"
    )
    db.add(a); db.commit(); db.refresh(a)
    # enqueue autonomous pipeline
    q.enqueue("app.workers.pipeline.run_pipeline", {"assignment_id": str(a.id)})
    return {"assignment_id": str(a.id), "status": "ingest_queued"}
