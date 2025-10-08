import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import MediaObject, Course
from ..schemas import (
    MediaObjectResponse,
    MediaDiscoveryRequest,
    MediaDiscoveryResponse,
    CaptionSearchRequest,
    CaptionSearchResult
)
from ..services.media_service import media_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/media", tags=["Media Objects"])

@router.post("/discover/{course_id}", response_model=MediaDiscoveryResponse)
async def discover_media_objects(
    course_id: str,
    background_tasks: BackgroundTasks,
    force_refresh: bool = False,
    db: Session = Depends(get_db)
):
    """Discover media objects and tracks in a Canvas course."""
    
    # Validate course exists
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    
    try:
        # Discover media objects
        result = await media_service.discover_media_objects(course_id, force_refresh)
        
        return MediaDiscoveryResponse(**result)
        
    except Exception as e:
        logger.error(f"Error discovering media objects for course {course_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to discover media objects: {str(e)}")

@router.post("/process/{media_object_id}")
async def process_media_tracks(
    media_object_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """Process media tracks to extract caption text."""
    
    # Validate media object exists
    media_obj = db.query(MediaObject).filter(MediaObject.id == media_object_id).first()
    if not media_obj:
        raise HTTPException(status_code=404, detail="Media object not found")
    
    try:
        # Process media tracks
        result = await media_service.process_media_tracks(media_object_id)
        
        return result
        
    except Exception as e:
        logger.error(f"Error processing media tracks for {media_object_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to process media tracks: {str(e)}")

@router.get("/course/{course_id}")
async def get_course_media_objects(
    course_id: str,
    db: Session = Depends(get_db)
):
    """Get all media objects for a course."""
    
    # Validate course exists
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    
    try:
        media_objects = media_service.get_media_objects(course_id)
        
        return {
            "course_id": course_id,
            "media_objects": media_objects,
            "total_objects": len(media_objects)
        }
        
    except Exception as e:
        logger.error(f"Error getting media objects for course {course_id}: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to get media objects")

@router.get("/{media_object_id}", response_model=MediaObjectResponse)
async def get_media_object(
    media_object_id: str,
    db: Session = Depends(get_db)
):
    """Get a specific media object with its tracks."""
    
    media_obj = db.query(MediaObject).filter(MediaObject.id == media_object_id).first()
    if not media_obj:
        raise HTTPException(status_code=404, detail="Media object not found")
    
    try:
        media_objects = media_service.get_media_objects(str(media_obj.course_id))
        
        # Find the specific media object
        for media_data in media_objects:
            if media_data["id"] == media_object_id:
                return MediaObjectResponse(**media_data)
        
        raise HTTPException(status_code=404, detail="Media object not found")
        
    except Exception as e:
        logger.error(f"Error getting media object {media_object_id}: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to get media object")

@router.post("/search/{course_id}")
async def search_captions(
    course_id: str,
    request: CaptionSearchRequest,
    db: Session = Depends(get_db)
):
    """Search for text in captions across all media objects in a course."""
    
    if not request.query.strip():
        raise HTTPException(status_code=400, detail="Search query cannot be empty")
    
    # Validate course exists
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    
    try:
        results = media_service.search_captions(
            course_id=course_id,
            query=request.query,
            media_type=request.media_type
        )
        
        return {
            "course_id": course_id,
            "query": request.query,
            "media_type_filter": request.media_type,
            "results": results,
            "total_matches": len(results)
        }
        
    except Exception as e:
        logger.error(f"Error searching captions for course {course_id}: {str(e)}")
        raise HTTPException(status_code=500, detail="Search failed")

@router.delete("/{media_object_id}")
async def delete_media_object(
    media_object_id: str,
    db: Session = Depends(get_db)
):
    """Delete a media object and its tracks."""
    
    media_obj = db.query(MediaObject).filter(MediaObject.id == media_object_id).first()
    if not media_obj:
        raise HTTPException(status_code=404, detail="Media object not found")
    
    try:
        # Delete media tracks first (cascade should handle this, but being explicit)
        from ..models import MediaTrack
        db.query(MediaTrack).filter(MediaTrack.media_object_id == media_object_id).delete()
        
        # Delete media object
        db.delete(media_obj)
        db.commit()
        
        return {"message": "Media object deleted successfully"}
        
    except Exception as e:
        logger.error(f"Error deleting media object {media_object_id}: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to delete media object")

@router.get("/health")
async def health_check():
    """Health check for media service."""
    try:
        # Test Canvas API connectivity
        if not media_service.canvas_base or not media_service.canvas_pat:
            return {
                "status": "unhealthy",
                "canvas_configured": False,
                "error": "Canvas API not configured"
            }
        
        return {
            "status": "healthy",
            "canvas_configured": True,
            "canvas_base": media_service.canvas_base,
            "supported_formats": ["webvtt", "srt"]
        }
    except Exception as e:
        return {
            "status": "unhealthy",
            "canvas_configured": False,
            "error": str(e)
        }
