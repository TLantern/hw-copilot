import re
from typing import Dict, Optional

LINK_RE = re.compile(r'<([^>]+)>; rel="(\w+)"')

def parse_link_header(value: Optional[str]) -> Dict[str, str]:
    if not value:
        return {}
    links: Dict[str, str] = {}
    for part in value.split(","):
        m = LINK_RE.search(part)
        if m:
            url, rel = m.group(1), m.group(2)
            links[rel] = url
    return links
