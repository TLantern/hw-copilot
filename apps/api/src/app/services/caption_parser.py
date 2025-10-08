import re
import logging
from typing import List, Dict, Any, Optional, Tuple
from dataclasses import dataclass

logger = logging.getLogger(__name__)

@dataclass
class CaptionCue:
    """Represents a single caption cue with timing and text."""
    start_time: float
    end_time: float
    text: str
    identifier: Optional[str] = None

class CaptionParser:
    """Parser for WebVTT and SRT caption formats."""
    
    def __init__(self):
        # WebVTT time format: 00:00:00.000
        self.webvtt_time_pattern = re.compile(r'(\d{2}):(\d{2}):(\d{2})\.(\d{3})')
        # SRT time format: 00:00:00,000
        self.srt_time_pattern = re.compile(r'(\d{2}):(\d{2}):(\d{2}),(\d{3})')
    
    def parse_webvtt(self, content: str) -> List[CaptionCue]:
        """
        Parse WebVTT format content.
        
        WebVTT format:
        WEBVTT
        
        [identifier]
        start_time --> end_time
        caption text
        """
        cues = []
        lines = content.strip().split('\n')
        
        i = 0
        while i < len(lines):
            line = lines[i].strip()
            
            # Skip header
            if line == 'WEBVTT' or line.startswith('NOTE'):
                i += 1
                continue
            
            # Skip empty lines
            if not line:
                i += 1
                continue
            
            # Check if this line contains timing
            if '-->' in line:
                # Parse timing
                timing_match = re.search(r'(\d{2}:\d{2}:\d{2}\.\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}\.\d{3})', line)
                if timing_match:
                    start_time = self._parse_time(timing_match.group(1), 'webvtt')
                    end_time = self._parse_time(timing_match.group(2), 'webvtt')
                    
                    # Get caption text (next non-empty lines)
                    text_lines = []
                    i += 1
                    while i < len(lines) and lines[i].strip():
                        text_lines.append(lines[i].strip())
                        i += 1
                    
                    if text_lines:
                        text = ' '.join(text_lines)
                        # Clean up WebVTT formatting
                        text = self._clean_webvtt_text(text)
                        cues.append(CaptionCue(start_time, end_time, text))
                    continue
            
            i += 1
        
        return cues
    
    def parse_srt(self, content: str) -> List[CaptionCue]:
        """
        Parse SRT format content.
        
        SRT format:
        1
        00:00:00,000 --> 00:00:05,000
        Caption text
        """
        cues = []
        lines = content.strip().split('\n')
        
        i = 0
        while i < len(lines):
            line = lines[i].strip()
            
            # Skip empty lines
            if not line:
                i += 1
                continue
            
            # Check if this is a sequence number
            if line.isdigit():
                sequence_num = line
                i += 1
                
                # Next line should be timing
                if i < len(lines):
                    timing_line = lines[i].strip()
                    timing_match = re.search(r'(\d{2}:\d{2}:\d{2},\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2},\d{3})', timing_line)
                    
                    if timing_match:
                        start_time = self._parse_time(timing_match.group(1), 'srt')
                        end_time = self._parse_time(timing_match.group(2), 'srt')
                        
                        # Get caption text (next non-empty lines)
                        text_lines = []
                        i += 1
                        while i < len(lines) and lines[i].strip():
                            text_lines.append(lines[i].strip())
                            i += 1
                        
                        if text_lines:
                            text = ' '.join(text_lines)
                            # Clean up SRT formatting
                            text = self._clean_srt_text(text)
                            cues.append(CaptionCue(start_time, end_time, text, sequence_num))
                        continue
            
            i += 1
        
        return cues
    
    def _parse_time(self, time_str: str, format_type: str) -> float:
        """Parse time string to seconds."""
        if format_type == 'webvtt':
            match = self.webvtt_time_pattern.match(time_str)
        else:  # srt
            match = self.srt_time_pattern.match(time_str)
        
        if match:
            hours, minutes, seconds, milliseconds = map(int, match.groups())
            total_seconds = hours * 3600 + minutes * 60 + seconds + milliseconds / 1000.0
            return total_seconds
        
        return 0.0
    
    def _clean_webvtt_text(self, text: str) -> str:
        """Clean WebVTT text formatting."""
        # Remove WebVTT tags like <c>, <b>, <i>, etc.
        text = re.sub(r'<[^>]+>', '', text)
        # Remove multiple spaces
        text = re.sub(r'\s+', ' ', text)
        return text.strip()
    
    def _clean_srt_text(self, text: str) -> str:
        """Clean SRT text formatting."""
        # Remove HTML tags if any
        text = re.sub(r'<[^>]+>', '', text)
        # Remove multiple spaces
        text = re.sub(r'\s+', ' ', text)
        return text.strip()
    
    def extract_full_text(self, cues: List[CaptionCue]) -> str:
        """Extract full text from caption cues."""
        return ' '.join(cue.text for cue in cues)
    
    def search_text(self, cues: List[CaptionCue], query: str) -> List[Dict[str, Any]]:
        """Search for text in caption cues."""
        results = []
        query_lower = query.lower()
        
        for cue in cues:
            if query_lower in cue.text.lower():
                results.append({
                    'start_time': cue.start_time,
                    'end_time': cue.end_time,
                    'text': cue.text,
                    'identifier': cue.identifier
                })
        
        return results
    
    def get_cue_at_time(self, cues: List[CaptionCue], timestamp: float) -> Optional[CaptionCue]:
        """Get the caption cue at a specific timestamp."""
        for cue in cues:
            if cue.start_time <= timestamp <= cue.end_time:
                return cue
        return None

# Global parser instance
caption_parser = CaptionParser()
