from sqlalchemy.orm import Session
from sqlalchemy import select
from ..db import SessionLocal
from .. import models
from .plan import build_plan
from .retriever import gather_sources
from .drafter import draft_any
from .validators import run_validators

def run_pipeline(payload: dict):
    assignment_id = payload.get("assignment_id")
    if not assignment_id:
        return
    db: Session = SessionLocal()
    try:
        a = db.get(models.Assignment, assignment_id)
        if not a:
            return
        a.status = "plan"; db.commit()
        plan = build_plan(a)

        a.status = "research"; db.commit()
        sources = gather_sources(a, plan)

        a.status = "draft"; db.commit()
        content_md = draft_any(a, sources, plan)

        a.status = "validate"; db.commit()
        metrics = run_validators(a, content_md, sources)

        prop = models.Proposal(
            assignment_id=a.id,
            content_md=content_md,
            coverage_score=metrics.get("coverage_score", 0.0),
            citation_count=metrics.get("citation_count", 0),
            hallucination_risk=metrics.get("hallucination_risk", 0.2),
            plagiarism_score=metrics.get("plagiarism_score", 0.05),
            ai_confidence=metrics.get("ai_confidence", 0.7),
            ready_for_review=True
        )
        db.add(prop)
        a.status = "review"
        db.commit()
    finally:
        db.close()
