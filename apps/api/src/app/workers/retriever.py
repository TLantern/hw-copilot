from playwright.sync_api import sync_playwright
from ..policy import guardrail

ALLOWLIST = [
    "https://wikipedia.org",
    "https://docs.python.org/3/",
    "https://numpy.org/doc/stable/",
]

def fetch(url: str) -> str:
    guardrail("fetch", url)
    with sync_playwright() as p:
        b = p.chromium.launch()
        c = b.new_context()
        pg = c.new_page()
        pg.goto(url, wait_until="domcontentloaded", timeout=30000)
        pg.add_script_tag(content="document.addEventListener('submit', e=>e.preventDefault())")
        text = pg.evaluate("() => document.body.innerText")
        b.close()
    return text

def gather_sources(assignment, plan):
    # Placeholder: fetch a few allowlisted docs for demo purposes
    texts = []
    for url in ALLOWLIST:
        try:
            texts.append({"url": url, "text": fetch(url)[:5000]})
        except Exception as e:
            texts.append({"url": url, "text": f"ERROR: {e}"})
    return texts
