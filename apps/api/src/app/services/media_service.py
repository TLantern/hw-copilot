import httpx
import time
import logging
from typing import List, Dict, Any, Optional, Tuple
from urllib.parse import urljoin
import asyncio

from ..db import get_db
from ..models import MediaObject, MediaTrack, Course
from ..config import settings
from .caption_parser import caption_parser
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

class MediaService:
    def __init__(self):
        self.canvas_base = settings.canvas_base
        self.canvas_pat = settings.canvas_pat
        
    async def _make_canvas_request(self, path: str, params: Dict[str, Any] = None) -> Dict[str, Any]:
        """Make authenticated request to Canvas API."""
        url = urljoin(self.canvas_base, f"/api/v1{path}")
        headers = {"Authorization": f"Bearer {self.canvas_pat}"}
        
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(url, headers=headers, params=params or {})
            response.raise_for_status()
            return response.json()
    
    async def discover_media_objects(self, course_id: str, force_refresh: bool = False) -> Dict[str, Any]:
        """
        Discover media objects in a Canvas course.
        Returns processing results and statistics.
        """
        db = next(get_db())
        start_time = time.time()
        
        try:
            # Validate course exists
            course = db.query(Course).filter(Course.id == course_id).first()
            if not course:
                raise ValueError(f"Course {course_id} not found")
            
            # Check if already processed recently (unless force refresh)
            if not force_refresh:
                recent_media = db.query(MediaObject).filter(
                    MediaObject.course_id == course_id,
                    MediaObject.created_at > time.time() - 3600  # Last hour
                ).first()
                if recent_media:
                    return {
                        "course_id": course_id,
                        "media_objects_found": 0,
                        "media_objects_processed": 0,
                        "processing_time": 0.0,
                        "message": "Media objects already discovered recently"
                    }
            
            # Get media objects from Canvas
            canvas_media_objects = await self._make_canvas_request(f"/courses/{course_id}/media_objects")
            
            media_objects_processed = 0
            
            for media_data in canvas_media_objects:
                canvas_media_id = str(media_data.get('id'))
                
                # Check if already exists
                existing_media = db.query(MediaObject).filter(
                    MediaObject.course_id == course_id,
                    MediaObject.canvas_media_id == canvas_media_id
                ).first()
                
                if existing_media and not force_refresh:
                    continue
                
                # Create or update media object
                if existing_media:
                    media_obj = existing_media
                else:
                    media_obj = MediaObject(
                        course_id=course_id,
                        canvas_media_id=canvas_media_id,
                        title=media_data.get('title', ''),
                        media_type=media_data.get('media_type', 'video'),
                        duration=media_data.get('duration', 0.0),
                        canvas_url=media_data.get('url', ''),
                        thumbnail_url=media_data.get('thumbnail_url', ''),
                        status='discovered'
                    )
                    db.add(media_obj)
                    db.flush()  # Get the ID
                
                # Get media tracks for this media object
                try:
                    media_tracks = await self._make_canvas_request(f"/media_objects/{canvas_media_id}/media_tracks")
                    
                    for track_data in media_tracks:
                        canvas_track_id = str(track_data.get('id'))
                        
                        # Check if track already exists
                        existing_track = db.query(MediaTrack).filter(
                            MediaTrack.media_object_id == media_obj.id,
                            MediaTrack.canvas_track_id == canvas_track_id
                        ).first()
                        
                        if existing_track and not force_refresh:
                            continue
                        
                        # Create or update media track
                        if existing_track:
                            track = existing_track
                        else:
                            track = MediaTrack(
                                media_object_id=media_obj.id,
                                canvas_track_id=canvas_track_id,
                                kind=track_data.get('kind', 'captions'),
                                locale=track_data.get('locale', 'en'),
                                content_url=track_data.get('url', ''),
                                content_format=track_data.get('content_type', 'webvtt'),
                                status='discovered'
                            )
                            db.add(track)
                
                except Exception as e:
                    logger.warning(f"Failed to get media tracks for media object {canvas_media_id}: {e}")
                
                media_objects_processed += 1
            
            db.commit()
            
            total_processing_time = time.time() - start_time
            
            return {
                "course_id": course_id,
                "media_objects_found": len(canvas_media_objects),
                "media_objects_processed": media_objects_processed,
                "processing_time": total_processing_time,
                "message": f"Successfully discovered {media_objects_processed} media objects"
            }
            
        except Exception as e:
            logger.error(f"Error discovering media objects for course {course_id}: {str(e)}")
            raise
        finally:
            db.close()
    
    async def process_media_tracks(self, media_object_id: str) -> Dict[str, Any]:
        """
        Process media tracks to extract caption text.
        """
        db = next(get_db())
        start_time = time.time()
        
        try:
            # Get media object
            media_obj = db.query(MediaObject).filter(MediaObject.id == media_object_id).first()
            if not media_obj:
                raise ValueError(f"Media object {media_object_id} not found")
            
            # Update status
            media_obj.status = "processing"
            db.commit()
            
            # Get unprocessed tracks
            tracks = db.query(MediaTrack).filter(
                MediaTrack.media_object_id == media_object_id,
                MediaTrack.extracted_text.is_(None)
            ).all()
            
            processed_tracks = 0
            
            for track in tracks:
                try:
                    # Download caption content
                    caption_content = await self._download_caption_content(track.content_url)
                    
                    if caption_content:
                        # Parse captions based on format
                        if track.content_format.lower() in ['webvtt', 'text/vtt']:
                            cues = caption_parser.parse_webvtt(caption_content)
                        elif track.content_format.lower() in ['srt', 'text/srt']:
                            cues = caption_parser.parse_srt(caption_content)
                        else:
                            logger.warning(f"Unsupported caption format: {track.content_format}")
                            continue
                        
                        # Extract full text
                        full_text = caption_parser.extract_full_text(cues)
                        
                        # Update track
                        track.extracted_text = full_text
                        track.processing_time = time.time() - start_time
                        
                        processed_tracks += 1
                        
                except Exception as e:
                    logger.error(f"Error processing track {track.id}: {str(e)}")
                    continue
            
            # Update media object status
            if processed_tracks > 0:
                media_obj.status = "processed"
            else:
                media_obj.status = "failed"
            
            db.commit()
            
            total_processing_time = time.time() - start_time
            
            return {
                "media_object_id": str(media_object_id),
                "tracks_processed": processed_tracks,
                "total_tracks": len(tracks),
                "processing_time": total_processing_time,
                "message": f"Successfully processed {processed_tracks} tracks"
            }
            
        except Exception as e:
            # Update status to failed
            if 'media_obj' in locals():
                media_obj.status = "failed"
                db.commit()
            
            logger.error(f"Error processing media tracks for {media_object_id}: {str(e)}")
            raise
        finally:
            db.close()
    
    async def _download_caption_content(self, url: str) -> Optional[str]:
        """Download caption content from URL."""
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                response = await client.get(url)
                response.raise_for_status()
                return response.text
        except Exception as e:
            logger.error(f"Error downloading caption content from {url}: {str(e)}")
            return None
    
    def get_media_objects(self, course_id: str) -> List[Dict[str, Any]]:
        """Get all media objects for a course."""
        db = next(get_db())
        
        try:
            media_objects = db.query(MediaObject).filter(MediaObject.course_id == course_id).all()
            
            result = []
            for media_obj in media_objects:
                # Get tracks for this media object
                tracks = db.query(MediaTrack).filter(MediaTrack.media_object_id == media_obj.id).all()
                
                track_data = []
                for track in tracks:
                    track_data.append({
                        "id": str(track.id),
                        "canvas_track_id": track.canvas_track_id,
                        "kind": track.kind,
                        "locale": track.locale,
                        "content_format": track.content_format,
                        "extracted_text": track.extracted_text,
                        "processing_time": track.processing_time,
                        "created_at": track.created_at
                    })
                
                result.append({
                    "id": str(media_obj.id),
                    "course_id": str(media_obj.course_id),
                    "canvas_media_id": media_obj.canvas_media_id,
                    "title": media_obj.title,
                    "media_type": media_obj.media_type,
                    "duration": media_obj.duration,
                    "canvas_url": media_obj.canvas_url,
                    "thumbnail_url": media_obj.thumbnail_url,
                    "status": media_obj.status,
                    "created_at": media_obj.created_at,
                    "media_tracks": track_data
                })
            
            return result
            
        finally:
            db.close()
    
    def search_captions(self, course_id: str, query: str, media_type: Optional[str] = None) -> List[Dict[str, Any]]:
        """Search for text in captions across all media objects in a course."""
        db = next(get_db())
        
        try:
            # Build query
            tracks_query = db.query(MediaTrack, MediaObject).join(MediaObject).filter(
                MediaObject.course_id == course_id,
                MediaTrack.extracted_text.ilike(f"%{query}%")
            )
            
            if media_type:
                tracks_query = tracks_query.filter(MediaObject.media_type == media_type)
            
            results = tracks_query.all()
            
            search_results = []
            for track, media_obj in results:
                # Find matches in the text
                text = track.extracted_text
                query_lower = query.lower()
                text_lower = text.lower()
                
                # Simple confidence scoring based on exact match
                confidence = 1.0 if query_lower in text_lower else 0.5
                
                search_results.append({
                    "media_object_id": str(media_obj.id),
                    "media_title": media_obj.title,
                    "media_type": media_obj.media_type,
                    "track_id": str(track.id),
                    "track_locale": track.locale,
                    "matched_text": text,
                    "confidence": confidence
                })
            
            return search_results
            
        finally:
            db.close()

# Global media service instance
media_service = MediaService()
