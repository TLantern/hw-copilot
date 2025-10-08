from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import desc
from .. import models
from ..db import get_db
from typing import List, Optional
from datetime import datetime

router = APIRouter(prefix="/assignment_results", tags=["assignment_results"])

@router.get("/")
def get_all_assignment_results(db: Session = Depends(get_db)):
    """Get all assignments with their generated proposals and status"""
    
    # Get all assignments ordered by most recent first
    assignments = db.query(models.Assignment).order_by(desc(models.Assignment.created_at)).all()
    
    results = []
    for assignment in assignments:
        # Get the latest proposal for this assignment
        proposal = db.query(models.Proposal).filter(
            models.Proposal.assignment_id == assignment.id
        ).first()
        
        # Get any reviews for this proposal
        reviews = []
        if proposal:
            reviews = db.query(models.Review).filter(
                models.Review.proposal_id == proposal.id
            ).all()
        
        assignment_data = {
            "assignment_id": str(assignment.id),
            "title": assignment.title,
            "type": assignment.type,
            "instructions": assignment.instructions,
            "status": assignment.status,
            "created_at": assignment.created_at.isoformat() if assignment.created_at else None,
            "proposal": None,
            "reviews": []
        }
        
        if proposal:
            assignment_data["proposal"] = {
                "proposal_id": str(proposal.id),
                "content_md": proposal.content_md,
                "word_count": len(proposal.content_md.split()) if proposal.content_md else 0,
                "coverage_score": proposal.coverage_score,
                "citation_count": proposal.citation_count,
                "hallucination_risk": proposal.hallucination_risk,
                "plagiarism_score": proposal.plagiarism_score,
                "ai_confidence": proposal.ai_confidence,
                "ready_for_review": proposal.ready_for_review,
                "created_at": proposal.created_at.isoformat() if proposal.created_at else None
            }
            
            for review in reviews:
                assignment_data["reviews"].append({
                    "review_id": str(review.id),
                    "reviewer": review.reviewer,
                    "justification": review.justification,
                    "changes_md": review.changes_md,
                    "approve": review.approve,
                    "created_at": review.created_at.isoformat() if review.created_at else None
                })
        
        results.append(assignment_data)
    
    return {
        "total_assignments": len(results),
        "assignments": results
    }

@router.get("/{assignment_id}")
def get_assignment_result(assignment_id: str, db: Session = Depends(get_db)):
    """Get detailed results for a specific assignment"""
    
    assignment = db.query(models.Assignment).filter(
        models.Assignment.id == assignment_id
    ).first()
    
    if not assignment:
        return {"error": "Assignment not found"}
    
    # Get the proposal
    proposal = db.query(models.Proposal).filter(
        models.Proposal.assignment_id == assignment.id
    ).first()
    
    # Get any reviews
    reviews = []
    if proposal:
        reviews = db.query(models.Review).filter(
            models.Review.proposal_id == proposal.id
        ).all()
    
    # Get processing history (proposal runs)
    processing_history = db.query(models.ProposalRun).filter(
        models.ProposalRun.assignment_id == assignment.id
    ).order_by(models.ProposalRun.created_at).all()
    
    result = {
        "assignment": {
            "assignment_id": str(assignment.id),
            "title": assignment.title,
            "type": assignment.type,
            "instructions": assignment.instructions,
            "rubric": assignment.rubric,
            "raw": assignment.raw,
            "status": assignment.status,
            "created_at": assignment.created_at.isoformat() if assignment.created_at else None
        },
        "proposal": None,
        "reviews": [],
        "processing_history": []
    }
    
    if proposal:
        result["proposal"] = {
            "proposal_id": str(proposal.id),
            "content_md": proposal.content_md,
            "word_count": len(proposal.content_md.split()) if proposal.content_md else 0,
            "coverage_score": proposal.coverage_score,
            "citation_count": proposal.citation_count,
            "hallucination_risk": proposal.hallucination_risk,
            "plagiarism_score": proposal.plagiarism_score,
            "ai_confidence": proposal.ai_confidence,
            "ready_for_review": proposal.ready_for_review,
            "created_at": proposal.created_at.isoformat() if proposal.created_at else None
        }
    
    for review in reviews:
        result["reviews"].append({
            "review_id": str(review.id),
            "reviewer": review.reviewer,
            "justification": review.justification,
            "changes_md": review.changes_md,
            "check_rubric": review.check_rubric,
            "check_sources": review.check_sources,
            "check_originality": review.check_originality,
            "approve": review.approve,
            "created_at": review.created_at.isoformat() if review.created_at else None
        })
    
    for run in processing_history:
        result["processing_history"].append({
            "phase": run.phase,
            "tool": run.tool,
            "input": run.input,
            "output": run.output,
            "created_at": run.created_at.isoformat() if run.created_at else None
        })
    
    return result
