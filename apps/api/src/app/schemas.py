from pydantic import BaseModel, Field
from typing import Optional, Any, Dict, List
from datetime import datetime

class IngestPayload(BaseModel):
    course_id: str
    title: str
    type: str
    due_at: Optional[str] = None
    instructions: Optional[str] = None
    rubric: Optional[Dict[str, Any]] = None
    raw: Optional[Dict[str, Any]] = None

class ReviewPayload(BaseModel):
    proposal_id: str
    justification: str = Field(min_length=200)
    changes_md: str
    check_rubric: bool
    check_sources: bool
    check_originality: bool
    approve: bool

class DocumentUploadResponse(BaseModel):
    document_id: str
    filename: str
    status: str
    message: str

class OCRResultResponse(BaseModel):
    id: str
    page_number: int
    extracted_text: str
    confidence_score: float
    processing_time: float
    created_at: datetime

class DocumentResponse(BaseModel):
    id: str
    filename: str
    file_type: str
    file_size: int
    status: str
    created_at: datetime
    ocr_results: List[OCRResultResponse] = []

class OCRProcessingRequest(BaseModel):
    document_id: str
    force_reprocess: bool = False

class OCRProcessingResponse(BaseModel):
    document_id: str
    status: str
    total_pages: int
    processed_pages: int
    processing_time: float
    message: str

class MediaTrackResponse(BaseModel):
    id: str
    canvas_track_id: str
    kind: str
    locale: str
    content_format: str
    extracted_text: str
    processing_time: float
    created_at: datetime

class MediaObjectResponse(BaseModel):
    id: str
    course_id: str
    canvas_media_id: str
    title: str
    media_type: str
    duration: float
    canvas_url: str
    thumbnail_url: str
    status: str
    created_at: datetime
    media_tracks: List[MediaTrackResponse] = []

class MediaDiscoveryRequest(BaseModel):
    course_id: str
    force_refresh: bool = False

class MediaDiscoveryResponse(BaseModel):
    course_id: str
    media_objects_found: int
    media_objects_processed: int
    processing_time: float
    message: str

class CaptionSearchRequest(BaseModel):
    course_id: str
    query: str
    media_type: Optional[str] = None  # video, audio, or None for all

class CaptionSearchResult(BaseModel):
    media_object_id: str
    media_title: str
    media_type: str
    track_id: str
    track_locale: str
    matched_text: str
    timestamp: Optional[float] = None
    confidence: float
