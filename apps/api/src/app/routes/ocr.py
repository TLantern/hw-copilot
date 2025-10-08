import os
import uuid
import shutil
from pathlib import Path
from typing import List, Optional
import logging

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Document, Course, OCRResult
from ..schemas import (
    DocumentUploadResponse, 
    DocumentResponse, 
    OCRResultResponse, 
    OCRProcessingRequest, 
    OCRProcessingResponse
)
from ..services.ocr_service import ocr_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ocr", tags=["OCR"])

# Create uploads directory if it doesn't exist
UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

@router.post("/upload", response_model=DocumentUploadResponse)
async def upload_document(
    course_id: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """Upload a document for OCR processing."""
    
    # Validate course exists
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    
    # Validate file format
    if not ocr_service.is_supported_format(file.filename):
        raise HTTPException(
            status_code=400, 
            detail=f"Unsupported file format. Supported formats: {', '.join(ocr_service.supported_formats)}"
        )
    
    # Check file size
    file_size = 0
    content = await file.read()
    file_size = len(content)
    
    if file_size > ocr_service.max_file_size:
        raise HTTPException(
            status_code=400, 
            detail=f"File too large. Maximum size: {ocr_service.max_file_size / (1024*1024):.1f}MB"
        )
    
    try:
        # Generate unique filename
        file_ext = Path(file.filename).suffix
        unique_filename = f"{uuid.uuid4()}{file_ext}"
        file_path = UPLOAD_DIR / unique_filename
        
        # Save file
        with open(file_path, "wb") as buffer:
            buffer.write(content)
        
        # Create document record
        document = Document(
            course_id=course_id,
            filename=file.filename,
            file_type=file_ext[1:],  # Remove the dot
            file_size=file_size,
            upload_path=str(file_path),
            status="uploaded"
        )
        
        db.add(document)
        db.commit()
        db.refresh(document)
        
        return DocumentUploadResponse(
            document_id=str(document.id),
            filename=document.filename,
            status=document.status,
            message="Document uploaded successfully"
        )
        
    except Exception as e:
        # Clean up file if database operation fails
        if 'file_path' in locals() and file_path.exists():
            file_path.unlink()
        
        logger.error(f"Error uploading document: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to upload document")

@router.post("/process/{document_id}", response_model=OCRProcessingResponse)
async def process_document(
    document_id: str,
    background_tasks: BackgroundTasks,
    force_reprocess: bool = False,
    db: Session = Depends(get_db)
):
    """Process a document for OCR extraction."""
    
    # Get document
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    # Check if file exists
    file_path = Path(document.upload_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Document file not found")
    
    try:
        # Process document
        result = ocr_service.process_document(
            document_id=document_id,
            file_path=str(file_path),
            force_reprocess=force_reprocess
        )
        
        return OCRProcessingResponse(**result)
        
    except Exception as e:
        logger.error(f"Error processing document {document_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to process document: {str(e)}")

@router.get("/documents/{document_id}", response_model=DocumentResponse)
async def get_document(
    document_id: str,
    db: Session = Depends(get_db)
):
    """Get document information and OCR results."""
    
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    # Get OCR results
    ocr_results = db.query(OCRResult).filter(
        OCRResult.document_id == document_id
    ).order_by(OCRResult.page_number).all()
    
    # Convert to response format
    ocr_responses = [
        OCRResultResponse(
            id=str(result.id),
            page_number=result.page_number,
            extracted_text=result.extracted_text,
            confidence_score=result.confidence_score,
            processing_time=result.processing_time,
            created_at=result.created_at
        )
        for result in ocr_results
    ]
    
    return DocumentResponse(
        id=str(document.id),
        filename=document.filename,
        file_type=document.file_type,
        file_size=document.file_size,
        status=document.status,
        created_at=document.created_at,
        ocr_results=ocr_responses
    )

@router.get("/documents/course/{course_id}")
async def get_course_documents(
    course_id: str,
    db: Session = Depends(get_db)
):
    """Get all documents for a course."""
    
    # Validate course exists
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    
    documents = db.query(Document).filter(Document.course_id == course_id).all()
    
    document_list = []
    for doc in documents:
        ocr_count = db.query(OCRResult).filter(OCRResult.document_id == doc.id).count()
        
        document_list.append({
            "id": str(doc.id),
            "filename": doc.filename,
            "file_type": doc.file_type,
            "file_size": doc.file_size,
            "status": doc.status,
            "created_at": doc.created_at,
            "ocr_pages_count": ocr_count
        })
    
    return {
        "course_id": course_id,
        "documents": document_list,
        "total_documents": len(document_list)
    }

@router.get("/search/{course_id}")
async def search_documents(
    course_id: str,
    query: str,
    db: Session = Depends(get_db)
):
    """Search for text in OCR results within a course."""
    
    if not query.strip():
        raise HTTPException(status_code=400, detail="Search query cannot be empty")
    
    # Validate course exists
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    
    try:
        results = ocr_service.search_text_in_documents(course_id, query)
        
        return {
            "course_id": course_id,
            "query": query,
            "results": results,
            "total_matches": len(results)
        }
        
    except Exception as e:
        logger.error(f"Error searching documents: {str(e)}")
        raise HTTPException(status_code=500, detail="Search failed")

@router.delete("/documents/{document_id}")
async def delete_document(
    document_id: str,
    db: Session = Depends(get_db)
):
    """Delete a document and its OCR results."""
    
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    try:
        # Delete OCR results
        db.query(OCRResult).filter(OCRResult.document_id == document_id).delete()
        
        # Delete document record
        db.delete(document)
        db.commit()
        
        # Delete file
        file_path = Path(document.upload_path)
        if file_path.exists():
            file_path.unlink()
        
        return {"message": "Document deleted successfully"}
        
    except Exception as e:
        logger.error(f"Error deleting document {document_id}: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to delete document")

@router.get("/health")
async def health_check():
    """Health check for OCR service."""
    try:
        # Test Tesseract availability
        import pytesseract
        pytesseract.get_tesseract_version()
        
        return {
            "status": "healthy",
            "tesseract_available": True,
            "supported_formats": list(ocr_service.supported_formats)
        }
    except Exception as e:
        return {
            "status": "unhealthy",
            "tesseract_available": False,
            "error": str(e)
        }
