from agent.classifier import classify

def test_classify_essay():
    assignment = {"name": "Essay Assignment", "instructions": "Write a reflection on..."}
    assert classify(assignment) == "essay"

def test_classify_quiz():
    assignment = {"name": "Quiz 1", "instructions": "Multiple choice questions"}
    assert classify(assignment) == "quiz"

def test_classify_problem_set():
    assignment = {"name": "Problem Set 3", "instructions": "Solve these questions"}
    assert classify(assignment) == "problem_set"
