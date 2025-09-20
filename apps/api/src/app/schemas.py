from pydantic import BaseModel, Field
from typing import Optional, Any, Dict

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
