import os
import time
import uuid
import io
from typing import List, Dict, Any, Optional, Tuple
from pathlib import Path
import logging

import pytesseract
from PIL import Image
import fitz  # PyMuPDF
from pdf2image import convert_from_path
import numpy as np

from ..db import get_db
from ..models import Document, OCRResult
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

class OCRService:
    def __init__(self):
        self.supported_formats = {'.pdf', '.png', '.jpg', '.jpeg', '.tiff', '.bmp'}
        self.max_file_size = 50 * 1024 * 1024  # 50MB
        
    def is_supported_format(self, filename: str) -> bool:
        """Check if file format is supported for OCR processing."""
        ext = Path(filename).suffix.lower()
        return ext in self.supported_formats
    
    def extract_text_from_image(self, image_path: str) -> Tuple[str, float, List[Dict]]:
        """
        Extract text from image using Tesseract OCR.
        Returns: (extracted_text, confidence_score, bounding_boxes)
        """
        try:
            # Open image
            image = Image.open(image_path)
            
            # Convert to RGB if necessary
            if image.mode != 'RGB':
                image = image.convert('RGB')
            
            # Get OCR data with bounding boxes
            ocr_data = pytesseract.image_to_data(image, output_type=pytesseract.Output.DICT)
            
            # Extract text and calculate confidence
            extracted_text = pytesseract.image_to_string(image)
            confidences = [int(conf) for conf in ocr_data['conf'] if int(conf) > 0]
            avg_confidence = sum(confidences) / len(confidences) if confidences else 0.0
            
            # Extract bounding boxes
            bounding_boxes = []
            for i, conf in enumerate(ocr_data['conf']):
                if int(conf) > 30:  # Only include high-confidence detections
                    bbox = {
                        'text': ocr_data['text'][i],
                        'confidence': int(conf),
                        'x': ocr_data['left'][i],
                        'y': ocr_data['top'][i],
                        'width': ocr_data['width'][i],
                        'height': ocr_data['height'][i]
                    }
                    bounding_boxes.append(bbox)
            
            return extracted_text.strip(), avg_confidence, bounding_boxes
            
        except Exception as e:
            logger.error(f"Error extracting text from image {image_path}: {str(e)}")
            raise
    
    def extract_text_from_pdf(self, pdf_path: str) -> List[Tuple[str, float, List[Dict]]]:
        """
        Extract text from PDF by converting pages to images and running OCR.
        Returns: List of (extracted_text, confidence_score, bounding_boxes) for each page
        """
        try:
            results = []
            
            # Method 1: Try direct text extraction first (faster for text-based PDFs)
            try:
                doc = fitz.open(pdf_path)
                for page_num in range(len(doc)):
                    page = doc[page_num]
                    text = page.get_text()
                    
                    if text.strip():  # If page has extractable text
                        results.append((text.strip(), 95.0, []))  # High confidence for direct extraction
                    else:
                        # Fall back to OCR for scanned pages
                        pix = page.get_pixmap()
                        img_data = pix.tobytes("png")
                        image = Image.open(io.BytesIO(img_data))
                        
                        text, confidence, bboxes = self.extract_text_from_image_object(image)
                        results.append((text, confidence, bboxes))
                
                doc.close()
                return results
                
            except Exception as e:
                logger.warning(f"Direct PDF text extraction failed, falling back to OCR: {str(e)}")
            
            # Method 2: Convert PDF to images and run OCR
            images = convert_from_path(pdf_path, dpi=300)
            
            for page_num, image in enumerate(images):
                text, confidence, bboxes = self.extract_text_from_image_object(image)
                results.append((text, confidence, bboxes))
            
            return results
            
        except Exception as e:
            logger.error(f"Error extracting text from PDF {pdf_path}: {str(e)}")
            raise
    
    def extract_text_from_image_object(self, image: Image.Image) -> Tuple[str, float, List[Dict]]:
        """Extract text from PIL Image object."""
        try:
            # Convert to RGB if necessary
            if image.mode != 'RGB':
                image = image.convert('RGB')
            
            # Get OCR data with bounding boxes
            ocr_data = pytesseract.image_to_data(image, output_type=pytesseract.Output.DICT)
            
            # Extract text and calculate confidence
            extracted_text = pytesseract.image_to_string(image)
            confidences = [int(conf) for conf in ocr_data['conf'] if int(conf) > 0]
            avg_confidence = sum(confidences) / len(confidences) if confidences else 0.0
            
            # Extract bounding boxes
            bounding_boxes = []
            for i, conf in enumerate(ocr_data['conf']):
                if int(conf) > 30:  # Only include high-confidence detections
                    bbox = {
                        'text': ocr_data['text'][i],
                        'confidence': int(conf),
                        'x': ocr_data['left'][i],
                        'y': ocr_data['top'][i],
                        'width': ocr_data['width'][i],
                        'height': ocr_data['height'][i]
                    }
                    bounding_boxes.append(bbox)
            
            return extracted_text.strip(), avg_confidence, bounding_boxes
            
        except Exception as e:
            logger.error(f"Error extracting text from image object: {str(e)}")
            raise
    
    def process_document(self, document_id: str, file_path: str, force_reprocess: bool = False) -> Dict[str, Any]:
        """
        Process a document for OCR extraction.
        Returns processing results and statistics.
        """
        db = next(get_db())
        start_time = time.time()
        
        try:
            # Get document from database
            document = db.query(Document).filter(Document.id == document_id).first()
            if not document:
                raise ValueError(f"Document {document_id} not found")
            
            # Check if already processed
            if not force_reprocess and document.status == "processed":
                existing_results = db.query(OCRResult).filter(OCRResult.document_id == document_id).all()
                if existing_results:
                    return {
                        "document_id": str(document_id),
                        "status": "already_processed",
                        "total_pages": len(existing_results),
                        "processed_pages": len(existing_results),
                        "processing_time": 0.0,
                        "message": "Document already processed"
                    }
            
            # Update document status
            document.status = "processing"
            db.commit()
            
            # Clear existing results if reprocessing
            if force_reprocess:
                db.query(OCRResult).filter(OCRResult.document_id == document_id).delete()
                db.commit()
            
            # Process based on file type
            file_ext = Path(file_path).suffix.lower()
            
            if file_ext == '.pdf':
                results = self.extract_text_from_pdf(file_path)
            else:
                # Single image file
                text, confidence, bboxes = self.extract_text_from_image(file_path)
                results = [(text, confidence, bboxes)]
            
            # Save results to database
            processed_pages = 0
            for page_num, (text, confidence, bboxes) in enumerate(results, 1):
                ocr_result = OCRResult(
                    document_id=document_id,
                    page_number=page_num,
                    extracted_text=text,
                    confidence_score=confidence,
                    bounding_boxes=bboxes,
                    processing_time=time.time() - start_time
                )
                db.add(ocr_result)
                processed_pages += 1
            
            # Update document status
            document.status = "processed"
            db.commit()
            
            total_processing_time = time.time() - start_time
            
            return {
                "document_id": str(document_id),
                "status": "completed",
                "total_pages": len(results),
                "processed_pages": processed_pages,
                "processing_time": total_processing_time,
                "message": f"Successfully processed {processed_pages} pages"
            }
            
        except Exception as e:
            # Update document status to failed
            if 'document' in locals():
                document.status = "failed"
                db.commit()
            
            logger.error(f"Error processing document {document_id}: {str(e)}")
            raise
            
        finally:
            db.close()
    
    def get_document_results(self, document_id: str) -> Optional[Dict[str, Any]]:
        """Get OCR results for a document."""
        db = next(get_db())
        
        try:
            document = db.query(Document).filter(Document.id == document_id).first()
            if not document:
                return None
            
            ocr_results = db.query(OCRResult).filter(OCRResult.document_id == document_id).order_by(OCRResult.page_number).all()
            
            return {
                "document": document,
                "ocr_results": ocr_results,
                "total_pages": len(ocr_results),
                "status": document.status
            }
            
        finally:
            db.close()
    
    def search_text_in_documents(self, course_id: str, search_query: str) -> List[Dict[str, Any]]:
        """Search for text across all OCR results in a course."""
        db = next(get_db())
        
        try:
            # Search in OCR results
            results = db.query(OCRResult, Document).join(Document).filter(
                Document.course_id == course_id,
                OCRResult.extracted_text.ilike(f"%{search_query}%")
            ).all()
            
            search_results = []
            for ocr_result, document in results:
                search_results.append({
                    "document_id": str(document.id),
                    "document_name": document.filename,
                    "page_number": ocr_result.page_number,
                    "matched_text": ocr_result.extracted_text,
                    "confidence_score": ocr_result.confidence_score,
                    "created_at": ocr_result.created_at
                })
            
            return search_results
            
        finally:
            db.close()

# Global OCR service instance
ocr_service = OCRService()
