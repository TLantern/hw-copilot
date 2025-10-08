# Media Objects API Documentation

## Overview

The Media Objects API provides functionality to discover, process, and search closed captions from Canvas video content. It integrates with the Canvas Media Objects API to extract and parse WebVTT and SRT caption files for text-based searching and analysis.

## Features

- **Canvas Integration**: Discovers media objects and tracks from Canvas courses
- **Caption Parsing**: Supports WebVTT and SRT caption formats
- **Text Extraction**: Extracts full text from caption files
- **Search Functionality**: Full-text search across all video captions
- **Multi-language Support**: Handles captions in different locales
- **Background Processing**: Asynchronous processing of media tracks

## API Endpoints

### Discover Media Objects
```
POST /media/discover/{course_id}
```
Discover media objects and tracks in a Canvas course.

**Parameters:**
- `course_id` (path): UUID of the course
- `force_refresh` (query): Force refresh even if recently processed

**Response:**
```json
{
  "course_id": "uuid",
  "media_objects_found": 5,
  "media_objects_processed": 3,
  "processing_time": 12.5,
  "message": "Successfully discovered 3 media objects"
}
```

### Process Media Tracks
```
POST /media/process/{media_object_id}
```
Process media tracks to extract caption text.

**Response:**
```json
{
  "media_object_id": "uuid",
  "tracks_processed": 2,
  "total_tracks": 2,
  "processing_time": 3.2,
  "message": "Successfully processed 2 tracks"
}
```

### Get Course Media Objects
```
GET /media/course/{course_id}
```
Get all media objects for a course.

**Response:**
```json
{
  "course_id": "uuid",
  "media_objects": [
    {
      "id": "uuid",
      "canvas_media_id": "12345",
      "title": "Lecture Video 1",
      "media_type": "video",
      "duration": 1800.0,
      "status": "processed",
      "media_tracks": [
        {
          "id": "uuid",
          "kind": "captions",
          "locale": "en",
          "content_format": "webvtt",
          "extracted_text": "Welcome to today's lecture...",
          "processing_time": 1.5
        }
      ]
    }
  ],
  "total_objects": 1
}
```

### Get Media Object
```
GET /media/{media_object_id}
```
Get a specific media object with its tracks.

### Search Captions
```
POST /media/search/{course_id}
```
Search for text in captions across all media objects.

**Request Body:**
```json
{
  "query": "machine learning",
  "media_type": "video"
}
```

**Response:**
```json
{
  "course_id": "uuid",
  "query": "machine learning",
  "media_type_filter": "video",
  "results": [
    {
      "media_object_id": "uuid",
      "media_title": "Lecture Video 1",
      "media_type": "video",
      "track_id": "uuid",
      "track_locale": "en",
      "matched_text": "Today we'll discuss machine learning algorithms...",
      "confidence": 1.0
    }
  ],
  "total_matches": 1
}
```

### Delete Media Object
```
DELETE /media/{media_object_id}
```
Delete a media object and its tracks.

### Health Check
```
GET /media/health
```
Check media service health and Canvas API configuration.

## Caption Format Support

### WebVTT Format
```
WEBVTT

1
00:00:00.000 --> 00:00:05.000
Hello, this is a test caption.

2
00:00:05.000 --> 00:00:10.000
This is the second caption line.
```

### SRT Format
```
1
00:00:00,000 --> 00:00:05,000
Hello, this is a test SRT caption.

2
00:00:05,000 --> 00:00:10,000
This is the second SRT caption line.
```

## Setup Instructions

### 1. Configure Canvas API

```bash
# Set Canvas API credentials in .env
CANVAS_BASE=https://your-school.instructure.com
CANVAS_PAT=your_personal_access_token
```

### 2. Run Database Migrations

```bash
# Apply the media tables migration
psql -d your_database -f migrations/0003_add_media_tables.sql
```

### 3. Test Installation

```bash
# Test media functionality
npm run test:media

# Test all services
npm run test:all
```

## Usage Examples

### Discover Media Objects in Course

```python
import requests

# Discover media objects
response = requests.post(
    'http://localhost:8000/media/discover/course-id',
    params={'force_refresh': False}
)
result = response.json()
print(f"Found {result['media_objects_found']} media objects")
```

### Process Media Tracks

```python
# Process media tracks for caption extraction
response = requests.post(
    'http://localhost:8000/media/process/media-object-id'
)
result = response.json()
print(f"Processed {result['tracks_processed']} tracks")
```

### Search Video Captions

```python
# Search for specific content in video captions
response = requests.post(
    'http://localhost:8000/media/search/course-id',
    json={
        'query': 'machine learning',
        'media_type': 'video'
    }
)
results = response.json()['results']
for result in results:
    print(f"Found in {result['media_title']}: {result['matched_text']}")
```

## Technical Details

### Canvas API Integration
- **Media Objects API**: Discovers video/audio content in courses
- **Media Tracks API**: Retrieves caption and subtitle tracks
- **Authentication**: Uses Canvas Personal Access Token (PAT)
- **Rate Limiting**: Built-in rate limiting and retry logic

### Caption Processing
- **WebVTT Parser**: Handles WebVTT format with timing and text extraction
- **SRT Parser**: Handles SRT format with sequence numbers and timing
- **Text Cleaning**: Removes formatting tags and normalizes spacing
- **Search Indexing**: Full-text search with PostgreSQL GIN indexes

### Database Schema
- **media_objects**: Stores Canvas media object metadata
- **media_tracks**: Stores caption tracks and extracted text
- **Indexes**: Optimized for search and retrieval
- **Constraints**: Prevents duplicate entries

## Error Handling

The API provides comprehensive error handling for:
- Canvas API connectivity issues
- Invalid course or media object IDs
- Caption format parsing errors
- Database connection problems
- Missing or inaccessible caption files

## Performance Considerations

- **Caching**: Media objects are cached to avoid redundant API calls
- **Background Processing**: Caption extraction runs asynchronously
- **Batch Processing**: Multiple tracks processed efficiently
- **Search Optimization**: Full-text search indexes for fast queries

## Security

- **API Authentication**: Canvas PAT authentication
- **Input Validation**: All inputs validated and sanitized
- **Error Sanitization**: Sensitive information not exposed in errors
- **Rate Limiting**: Prevents API abuse

## Monitoring

- **Health Checks**: Service health monitoring endpoint
- **Processing Metrics**: Track processing times and success rates
- **Error Logging**: Comprehensive logging for debugging
- **Performance Tracking**: Monitor API response times

## Integration with OCR

The Media Objects API complements the OCR API by:
- **Text Sources**: OCR handles documents, Media handles video captions
- **Unified Search**: Both can be searched together for comprehensive content discovery
- **Course Integration**: Both are linked to courses for organized content management
- **Processing Pipeline**: Both use similar background processing patterns
