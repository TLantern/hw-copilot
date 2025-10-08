import requests
from ..policy import guardrail

ALLOWLIST = [
    "https://wikipedia.org",
    "https://docs.python.org/3/",
    "https://numpy.org/doc/stable/",
]

def fetch(url: str) -> str:
    guardrail("fetch", url)
    try:
        # Use requests instead of Playwright to avoid threading issues in worker
        response = requests.get(url, timeout=10, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })
        response.raise_for_status()
        return response.text[:10000]  # Limit to prevent memory issues
    except Exception as e:
        return f"Error fetching {url}: {str(e)}"

def gather_sources(assignment, plan):
    # Placeholder: fetch a few allowlisted docs for demo purposes
    texts = []
    for url in ALLOWLIST:
        try:
            texts.append({"url": url, "text": fetch(url)[:5000]})
        except Exception as e:
            texts.append({"url": url, "text": f"ERROR: {e}"})
    return texts
