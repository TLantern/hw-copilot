from pydantic import BaseModel
from typing import Optional

class AssignmentOut(BaseModel):
    canvas_course_id: int
    canvas_assignment_id: int
    name: str
    due_at: Optional[str]
    submission_types: Optional[str]
