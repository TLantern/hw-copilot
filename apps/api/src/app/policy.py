from urllib.parse import urlparse

ALLOWED_READ_DOMAINS = {
  "arxiv.org","scholar.google.com","jstor.org","nature.com","acm.org","ieee.org",
  "wikipedia.org","docs.python.org","pandas.pydata.org","numpy.org"
}
BLOCKED_ACTIONS = {"form.submit","canvas.login","grade.submit","quiz.click","lms.api.write"}

def allow_url(url: str) -> bool:
    host = (urlparse(url).hostname or "").lower()
    return any(host == d or host.endswith("." + d) for d in ALLOWED_READ_DOMAINS)

def guardrail(action: str, url: str | None = None):
    if action in BLOCKED_ACTIONS:
        raise PermissionError(f"Action '{action}' is disallowed.")
    if url and not allow_url(url):
        raise PermissionError(f"Domain not allowed: {url}")
