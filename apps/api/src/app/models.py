from sqlalchemy import Column, String, Text, Integer, Float, Boolean, ForeignKey, DateTime
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
from .db import Base

class Course(Base):
    __tablename__ = "courses"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(Text)
    code = Column(Text)
    term = Column(Text)

class Assignment(Base):
    __tablename__ = "assignments"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(UUID(as_uuid=True), ForeignKey("courses.id"), nullable=False)
    title = Column(Text, nullable=False)
    type = Column(Text)  # essay/problem_set/coding/lab/quiz
    due_at = Column(DateTime, nullable=True)
    instructions = Column(Text)
    rubric = Column(JSONB)
    raw = Column(JSONB)
    status = Column(Text, default="ingest")  # ingest, plan, research, draft, validate, review, exported
    created_at = Column(DateTime, default=datetime.utcnow)

    course = relationship("Course")

class ProposalRun(Base):
    __tablename__ = "proposal_runs"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assignment_id = Column(UUID(as_uuid=True), ForeignKey("assignments.id"))
    phase = Column(Text)  # plan/research/draft/validate
    tool = Column(Text)   # browser, calculator, code_runner, retriever
    input = Column(JSONB)
    output = Column(JSONB)
    trace = Column(JSONB)
    created_at = Column(DateTime, default=datetime.utcnow)

class Proposal(Base):
    __tablename__ = "proposals"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assignment_id = Column(UUID(as_uuid=True), ForeignKey("assignments.id"))
    content_md = Column(Text)
    coverage_score = Column(Float)
    citation_count = Column(Integer)
    hallucination_risk = Column(Float)
    plagiarism_score = Column(Float)
    ai_confidence = Column(Float)
    ready_for_review = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

class Review(Base):
    __tablename__ = "reviews"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    proposal_id = Column(UUID(as_uuid=True), ForeignKey("proposals.id"))
    reviewer = Column(Text)
    justification = Column(Text)
    changes_md = Column(Text)
    check_rubric = Column(Boolean)
    check_sources = Column(Boolean)
    check_originality = Column(Boolean)
    approve = Column(Boolean)
    created_at = Column(DateTime, default=datetime.utcnow)

class Document(Base):
    __tablename__ = "documents"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(UUID(as_uuid=True), ForeignKey("courses.id"), nullable=False)
    filename = Column(Text, nullable=False)
    file_type = Column(Text)  # pdf, image, etc.
    file_size = Column(Integer)
    upload_path = Column(Text)
    status = Column(Text, default="uploaded")  # uploaded, processing, processed, failed
    created_at = Column(DateTime, default=datetime.utcnow)
    
    course = relationship("Course")
    ocr_results = relationship("OCRResult", back_populates="document")

class OCRResult(Base):
    __tablename__ = "ocr_results"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id = Column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=False)
    page_number = Column(Integer, nullable=False)
    extracted_text = Column(Text)
    confidence_score = Column(Float)
    bounding_boxes = Column(JSONB)  # Store text bounding boxes
    processing_time = Column(Float)  # Time taken to process this page
    created_at = Column(DateTime, default=datetime.utcnow)
    
    document = relationship("Document", back_populates="ocr_results")

class MediaObject(Base):
    __tablename__ = "media_objects"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(UUID(as_uuid=True), ForeignKey("courses.id"), nullable=False)
    canvas_media_id = Column(String, nullable=False)  # Canvas media object ID
    title = Column(Text)
    media_type = Column(String)  # video, audio
    duration = Column(Float)  # Duration in seconds
    canvas_url = Column(Text)  # Canvas media URL
    thumbnail_url = Column(Text)
    status = Column(Text, default="discovered")  # discovered, processing, processed, failed
    created_at = Column(DateTime, default=datetime.utcnow)
    
    course = relationship("Course")
    media_tracks = relationship("MediaTrack", back_populates="media_object")

class MediaTrack(Base):
    __tablename__ = "media_tracks"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    media_object_id = Column(UUID(as_uuid=True), ForeignKey("media_objects.id"), nullable=False)
    canvas_track_id = Column(String, nullable=False)  # Canvas media track ID
    kind = Column(String)  # captions, subtitles
    locale = Column(String)  # en, es, etc.
    content_url = Column(Text)  # URL to caption content
    content_format = Column(String)  # webvtt, srt
    extracted_text = Column(Text)  # Parsed caption text
    processing_time = Column(Float)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    media_object = relationship("MediaObject", back_populates="media_tracks")
