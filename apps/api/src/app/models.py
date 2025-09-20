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
