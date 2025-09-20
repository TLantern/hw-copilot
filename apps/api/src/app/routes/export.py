from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from .. import models
from ..db import get_db
from pathlib import Path
import uuid

router = APIRouter(prefix="/export", tags=["export"])

@router.post("/docx")
def export_docx(proposal_id: str, db: Session = Depends(get_db)):
    prop = db.get(models.Proposal, proposal_id)
    if not prop:
        raise HTTPException(404, "Proposal not found")
    # Minimal docx-free export: write markdown file; you can add python-docx later.
    export_id = str(uuid.uuid4())
    out = Path(f"/mnt/data/exports/{export_id}.md")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(prop.content_md or "", encoding="utf-8")
    return {"download_url": f"sandbox:/mnt/data/exports/{export_id}.md"}
