from typing import Literal

def classify(assignment: dict) -> Literal["essay", "problem_set", "quiz", "unknown"]:
    name = (assignment.get("name") or "").lower()
    instr = (assignment.get("instructions") or "").lower()
    if any(k in name+instr for k in ["quiz", "multiple choice", "mcq"]):
        return "quiz"
    if any(k in name+instr for k in ["essay", "reflection", "report"]):
        return "essay"
    if any(k in name+instr for k in ["problem set", "pset", "questions", "worksheet"]):
        return "problem_set"
    return "unknown"
