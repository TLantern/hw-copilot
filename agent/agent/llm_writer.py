# Placeholder: call your LLM with a style/tone system prompt

def write_essay(assignment: dict) -> dict:
    instructions = assignment.get("instructions", "")
    # TODO: call LLM
    return {
        "draft": f"[DRAFT IN YOUR TONE]\n\n{instructions}\n\n<write essay here>",
        "citations": []
    }
