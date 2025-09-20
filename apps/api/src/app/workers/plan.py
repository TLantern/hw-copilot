def build_plan(assignment):
    # Extremely simple placeholder plan
    t = (assignment.type or "essay").lower()
    steps = ["parse_instructions","collect_sources","outline","draft","validate"]
    if t == "problem_set":
        steps = ["parse_instructions","collect_sources","per_question_draft","math_check","validate"]
    return {"type": t, "steps": steps}
