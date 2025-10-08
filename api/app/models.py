from datetime import datetime
from typing import Optional
from sqlmodel import SQLModel, Field

class User(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    external_id: str = Field(index=True, unique=True)  # Canvas user id or your auth id
    created_at: datetime = Field(default_factory=datetime.utcnow)

class TokenBundle(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True)
    access_token: str
    refresh_token: Optional[str] = None
    expires_at: int  # epoch seconds

class Course(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True)
    canvas_course_id: int = Field(index=True)
    name: str
    workflow_state: str | None = None

class Assignment(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True)
    canvas_course_id: int = Field(index=True)
    canvas_assignment_id: int = Field(index=True)
    name: str
    due_at: Optional[str] = None
    submission_types: str | None = None
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class Submission(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True)
    canvas_course_id: int = Field(index=True)
    canvas_assignment_id: int = Field(index=True)
    state: str | None = None  # submitted/graded/missing
    score: float | None = None
    updated_at: datetime = Field(default_factory=datetime.utcnow)
