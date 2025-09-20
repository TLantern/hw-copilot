def run_validators(assignment, content_md: str, sources: list[dict]):
    # Minimal placeholder metrics. Replace with proper rubric/citation/originality checks.
    citation_count = sum(1 for s in sources if s.get("url"))
    return {
        "coverage_score": 0.7,
        "citation_count": citation_count,
        "hallucination_risk": 0.2,
        "plagiarism_score": 0.05,
        "ai_confidence": 0.75,
    }
