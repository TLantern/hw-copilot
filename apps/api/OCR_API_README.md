# OCR API Documentation

## Overview

The OCR API provides functionality to extract text from course PDFs and materials using Optical Character Recognition (OCR). It supports multiple file formats and provides comprehensive text extraction with confidence scores and bounding box information.

## Features

- **Multi-format Support**: PDF, PNG, JPG, JPEG, TIFF, BMP
- **PDF Processing**: Handles both text-based and scanned PDFs
- **Confidence Scoring**: Provides OCR confidence scores for quality assessment
- **Bounding Boxes**: Returns text location information for each detected word
- **Search Functionality**: Full-text search across all processed documents
- **Course Integration**: Links documents to specific courses
- **Background Processing**: Asynchronous document processing

## API Endpoints

### Upload Document
```
POST /ocr/upload
```
Upload a document for OCR processing.

**Parameters:**
- `course_id` (form): UUID of the course
- `file` (file): Document file to upload

**Response:**
```json
{
  "document_id": "uuid",
  "filename": "document.pdf",
  "status": "uploaded",
  "message": "Document uploaded successfully"
}
```

### Process Document
```
POST /ocr/process/{document_id}
```
Process a document for OCR text extraction.

**Parameters:**
- `document_id` (path): UUID of the document
- `force_reprocess` (query): Force reprocessing if already processed

**Response:**
```json
{
  "document_id": "uuid",
  "status": "completed",
  "total_pages": 5,
  "processed_pages": 5,
  "processing_time": 12.5,
  "message": "Successfully processed 5 pages"
}
```

### Get Document
```
GET /ocr/documents/{document_id}
```
Retrieve document information and OCR results.

**Response:**
```json
{
  "id": "uuid",
  "filename": "document.pdf",
  "file_type": "pdf",
  "file_size": 1024000,
  "status": "processed",
  "created_at": "2025-01-27T10:00:00Z",
  "ocr_results": [
    {
      "id": "uuid",
      "page_number": 1,
      "extracted_text": "Page content...",
      "confidence_score": 95.5,
      "processing_time": 2.1,
      "created_at": "2025-01-27T10:00:00Z"
    }
  ]
}
```

### Get Course Documents
```
GET /ocr/documents/course/{course_id}
```
Get all documents for a specific course.

### Search Documents
```
GET /ocr/search/{course_id}?query=search_term
```
Search for text across all OCR results in a course.

### Delete Document
```
DELETE /ocr/documents/{document_id}
```
Delete a document and its OCR results.

### Health Check
```
GET /ocr/health
```
Check OCR service health and dependencies.

## Setup Instructions

### 1. Install Dependencies

```bash
# Install Python dependencies
pip install pytesseract pillow pdf2image pymupdf python-multipart

# Install Tesseract OCR (macOS)
brew install tesseract

# Install Tesseract OCR (Ubuntu/Debian)
sudo apt-get install tesseract-ocr

# Install Tesseract OCR (CentOS/RHEL)
sudo yum install tesseract
```

### 2. Run Database Migrations

```bash
# Apply the OCR tables migration
psql -d your_database -f migrations/0002_add_ocr_tables.sql
```

### 3. Test Installation

```bash
# Run the test script
python test_ocr.py

# Run the setup script
python setup_ocr.py
```

### 4. Start the API Server

```bash
uvicorn src.app.main:app --reload
```

## Usage Examples

### Upload and Process a PDF

```python
import requests

# Upload document
with open('course_material.pdf', 'rb') as f:
    response = requests.post(
        'http://localhost:8000/ocr/upload',
        files={'file': f},
        data={'course_id': 'your-course-id'}
    )
    
document_id = response.json()['document_id']

# Process document
response = requests.post(f'http://localhost:8000/ocr/process/{document_id}')
print(response.json())
```

### Search for Text

```python
# Search for specific text
response = requests.get(
    'http://localhost:8000/ocr/search/your-course-id',
    params={'query': 'machine learning'}
)
results = response.json()['results']
```

## Technical Details

### OCR Engine
- **Tesseract OCR**: Version 5.5.1 or higher
- **Language Support**: English (default), can be extended
- **Image Processing**: PIL/Pillow for image manipulation
- **PDF Processing**: PyMuPDF for direct text extraction, pdf2image for scanned PDFs

### Performance
- **File Size Limit**: 50MB per document
- **Processing Time**: ~2-5 seconds per page (depending on complexity)
- **Confidence Threshold**: 30% minimum for bounding box inclusion

### Database Schema
- **documents**: Stores document metadata
- **ocr_results**: Stores extracted text and OCR data per page
- **Indexes**: Optimized for search and retrieval

## Error Handling

The API provides comprehensive error handling for:
- Unsupported file formats
- File size limits
- OCR processing failures
- Database connection issues
- Missing documents or courses

## Security Considerations

- File uploads are validated for format and size
- Documents are stored in a secure uploads directory
- Database queries use parameterized statements
- File cleanup on deletion prevents storage bloat

## Monitoring

- Health check endpoint for service monitoring
- Processing time tracking for performance analysis
- Confidence scores for quality assessment
- Comprehensive logging for debugging
