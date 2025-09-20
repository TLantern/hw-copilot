def _tone():
    return "direct, ambitious, analytical, concise"

def draft_any(assignment, sources, plan):
    t = (assignment.type or "essay").lower()
    src_list = "\n".join(f"- {s['url']}" for s in sources)
    if t == "essay":
        return f"""# Draft: {assignment.title}

**Tone:** {_tone()}

## Thesis
State a clear thesis grounded in class material.

## Key Arguments (5)
1. ...
2. ...
3. ...
4. ...
5. ...

## Counterargument
Address the strongest opposing view and resolve it.

## References
{src_list}
"""
    if t == "problem_set":
        return f"""# Solution Pack: {assignment.title}

### Q1
**Restate:** ...
**Knowns/Units:** ...
**Approach:** ...
**Work:** ...
**Answer:** ...

### Q2
(repeat)

## Checks
- Units consistent
- Edge cases tested
- Cited references
{src_list}
"""
    if t == "coding":
        return f"""# Code Task: {assignment.title}

- Repo scaffold with functions and tests (to implement)
- Explain complexity goals, interfaces, and acceptance criteria.

## References
{src_list}
"""
    return f"""# Draft: {assignment.title}

(General draft template)

## References
{src_list}
"""
