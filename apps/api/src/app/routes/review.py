from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..schemas import ReviewPayload
from .. import models
from ..db import get_db

router = APIRouter(prefix="/review", tags=["review"])

@router.post("/submit")
def submit_review(r: ReviewPayload, db: Session = Depends(get_db)):
    prop = db.get(models.Proposal, r.proposal_id)
    if not prop or not prop.ready_for_review:
        raise HTTPException(404, "Proposal not found or not ready")
    if not (r.check_rubric and r.check_sources and r.check_originality):
        raise HTTPException(400, "All checks must be affirmed.")
    rev = models.Review(
        proposal_id=prop.id, reviewer="ten", justification=r.justification,
        changes_md=r.changes_md, check_rubric=r.check_rubric,
        check_sources=r.check_sources, check_originality=r.check_originality,
        approve=r.approve
    )
    db.add(rev)
    # move assignment to review/exported depending on approval
    assign = db.get(models.Assignment, prop.assignment_id)
    if assign:
        assign.status = "review" if not r.approve else "exported"
    db.commit()
    return {"ok": True, "assignment_status": assign.status if assign else None}
