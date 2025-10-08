import logging
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel

from ..db import get_db
from ..models import Course, Assignment, Document, MediaObject
from ..services.canvas_pull_service import canvas_pull_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/canvas", tags=["Canvas Integration"])

# Request/Response Models
class CanvasPullRequest(BaseModel):
    course_id: str
    force_refresh: bool = False
    include_modules: bool = True
    include_assignments: bool = True
    include_pdfs: bool = True
    include_videos: bool = True

class CanvasPullResponse(BaseModel):
    course_id: str
    status: str
    modules_processed: int = 0
    assignments_processed: int = 0
    pdfs_processed: int = 0
    videos_processed: int = 0
    processing_time: float = 0.0
    errors: List[str] = []
    message: str = ""

class CourseStatusResponse(BaseModel):
    course_id: str
    last_pull: Optional[str] = None
    content_summary: Dict[str, int] = {}
    status: str = "unknown"

@router.post("/pull", response_model=CanvasPullResponse)
async def pull_course_content(
    request: CanvasPullRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """
    Comprehensive Canvas course content pull:
    - Modules hierarchy
    - Module items (PDFs, pages, links, assignments)
    - Video embeds with transcript extraction
    - PDF download and OCR processing
    - Assignment details with rubrics
    """
    try:
        # Validate course exists
        course = db.query(Course).filter(Course.id == request.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        
        logger.info(f"Starting Canvas pull for course {request.course_id}")
        
        # Execute pull operation
        result = await canvas_pull_service.pull_course_content(
            course_id=request.course_id,
            force_refresh=request.force_refresh,
            include_modules=request.include_modules,
            include_assignments=request.include_assignments,
            include_pdfs=request.include_pdfs,
            include_videos=request.include_videos
        )
        
        return CanvasPullResponse(**result)
        
    except Exception as e:
        logger.error(f"Error in Canvas pull: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Canvas pull failed: {str(e)}")

@router.get("/courses/{course_id}/modules")
async def get_course_modules(
    course_id: str,
    db: Session = Depends(get_db)
):
    """Get module hierarchy for a course"""
    try:
        # Validate course exists
        course = db.query(Course).filter(Course.id == course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        
        modules = await canvas_pull_service.get_course_modules(course_id)
        return {"modules": modules, "total": len(modules)}
        
    except Exception as e:
        logger.error(f"Error fetching modules for course {course_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch modules: {str(e)}")

@router.get("/modules/{module_id}/items")
async def get_module_items(
    module_id: str,
    db: Session = Depends(get_db)
):
    """Drill into module items (PDFs, pages, links, assignments)"""
    try:
        items = await canvas_pull_service.get_module_items(module_id)
        return {"items": items, "total": len(items)}
        
    except Exception as e:
        logger.error(f"Error fetching module items for module {module_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch module items: {str(e)}")

@router.get("/assignments/{assignment_id}")
async def get_assignment_detail(
    assignment_id: str,
    db: Session = Depends(get_db)
):
    """Get detailed assignment description and rubric"""
    try:
        assignment = await canvas_pull_service.get_assignment_detail(assignment_id)
        if not assignment:
            raise HTTPException(status_code=404, detail="Assignment not found")
        
        return assignment
        
    except Exception as e:
        logger.error(f"Error fetching assignment {assignment_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch assignment: {str(e)}")

@router.get("/courses/{course_id}/status", response_model=CourseStatusResponse)
async def get_course_pull_status(
    course_id: str,
    db: Session = Depends(get_db)
):
    """Get status of course content pull operations"""
    try:
        # Validate course exists
        course = db.query(Course).filter(Course.id == course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        
        status = await canvas_pull_service.get_course_status(course_id, db)
        return CourseStatusResponse(**status)
        
    except Exception as e:
        logger.error(f"Error getting course status for {course_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to get course status: {str(e)}")

@router.get("/courses/{course_id}/assignments")
async def get_course_assignments(
    course_id: str,
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)
):
    """Get all assignments for a course with pagination"""
    try:
        # Validate course exists
        course = db.query(Course).filter(Course.id == course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        
        assignments = await canvas_pull_service.get_course_assignments(course_id, limit, offset)
        return assignments
        
    except Exception as e:
        logger.error(f"Error fetching assignments for course {course_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch assignments: {str(e)}")

@router.post("/courses/{course_id}/categorize")
async def categorize_assignments(
    course_id: str,
    db: Session = Depends(get_db)
):
    """Categorize assignments (Quiz vs Essay vs Problem Set)"""
    try:
        # Validate course exists
        course = db.query(Course).filter(Course.id == course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        
        result = await canvas_pull_service.categorize_assignments(course_id, db)
        return result
        
    except Exception as e:
        logger.error(f"Error categorizing assignments for course {course_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to categorize assignments: {str(e)}")

@router.get("/health")
async def health_check():
    """Health check for Canvas service"""
    try:
        return await canvas_pull_service.health_check()
    except Exception as e:
        return {
            "status": "unhealthy",
            "error": str(e)
        }
