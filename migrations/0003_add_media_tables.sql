-- Migration: Add Media Objects and Tracks tables
-- Created: 2025-01-27

-- Create media_objects table
CREATE TABLE IF NOT EXISTS media_objects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    canvas_media_id VARCHAR NOT NULL,
    title TEXT,
    media_type VARCHAR,
    duration FLOAT,
    canvas_url TEXT,
    thumbnail_url TEXT,
    status VARCHAR DEFAULT 'discovered',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create media_tracks table
CREATE TABLE IF NOT EXISTS media_tracks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    media_object_id UUID NOT NULL REFERENCES media_objects(id) ON DELETE CASCADE,
    canvas_track_id VARCHAR NOT NULL,
    kind VARCHAR,
    locale VARCHAR,
    content_url TEXT,
    content_format VARCHAR,
    extracted_text TEXT,
    processing_time FLOAT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_media_objects_course_id ON media_objects(course_id);
CREATE INDEX IF NOT EXISTS idx_media_objects_canvas_id ON media_objects(canvas_media_id);
CREATE INDEX IF NOT EXISTS idx_media_objects_status ON media_objects(status);
CREATE INDEX IF NOT EXISTS idx_media_tracks_media_object_id ON media_tracks(media_object_id);
CREATE INDEX IF NOT EXISTS idx_media_tracks_canvas_id ON media_tracks(canvas_track_id);

-- Create full-text search index for media tracks
CREATE INDEX IF NOT EXISTS idx_media_tracks_text_search ON media_tracks USING gin(to_tsvector('english', extracted_text));

-- Create unique constraint to prevent duplicate media objects
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_objects_course_canvas_unique ON media_objects(course_id, canvas_media_id);

-- Create unique constraint to prevent duplicate tracks
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_tracks_media_canvas_unique ON media_tracks(media_object_id, canvas_track_id);
