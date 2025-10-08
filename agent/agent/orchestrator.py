import asyncio
from typing import Dict, Any
from .llm_client import GPT5MiniClient
from .browser_runner import take_quiz

class AssignmentOrchestrator:
    def __init__(self):
        self.llm_client = GPT5MiniClient()
    
    async def process_assignment(self, assignment: Dict[str, Any]) -> Dict[str, Any]:
        """
        Process an assignment using GPT-5 Mini
        
        Input: assignment dict with Canvas assignment data
        Output: processed assignment with AI-generated content
        """
        
        # Step 1: Classify the assignment type
        assignment_type = await self.llm_client.classify_assignment(assignment)
        assignment["ai_classification"] = assignment_type
        
        # Step 2: Generate content based on type
        if assignment_type == "essay":
            content = await self.llm_client.generate_essay_draft(assignment)
        elif assignment_type == "problem_set":
            content = await self.llm_client.solve_problem_set(assignment)
        elif assignment_type == "quiz":
            content = take_quiz(assignment)  # Browser automation
        else:
            content = {
                "note": f"Unsupported assignment type: {assignment_type}",
                "suggestion": "Manual review required"
            }
        
        # Step 3: Compile results
        result = {
            "assignment_id": assignment.get("id"),
            "assignment_name": assignment.get("name"),
            "classification": assignment_type,
            "ai_generated_content": content,
            "processing_timestamp": asyncio.get_event_loop().time(),
            "model_used": "gpt-5-mini"
        }
        
        return result
    
    async def batch_process_assignments(self, assignments: list[Dict[str, Any]]) -> list[Dict[str, Any]]:
        """Process multiple assignments concurrently"""
        
        tasks = [self.process_assignment(assignment) for assignment in assignments]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        
        # Handle any exceptions
        processed_results = []
        for i, result in enumerate(results):
            if isinstance(result, Exception):
                processed_results.append({
                    "assignment_id": assignments[i].get("id"),
                    "error": str(result),
                    "classification": "error"
                })
            else:
                processed_results.append(result)
        
        return processed_results

# Legacy function for backward compatibility
async def run(assignment: dict) -> dict:
    """Legacy function - use AssignmentOrchestrator.process_assignment instead"""
    orchestrator = AssignmentOrchestrator()
    return await orchestrator.process_assignment(assignment)

# Demo function
async def demo():
    """Demo the orchestrator with sample assignment"""
    sample_assignment = {
        "id": "demo_001",
        "name": "Essay on Climate Change",
        "instructions": "Write a 500-word essay discussing the causes and effects of climate change. Include at least three specific examples and propose one solution.",
        "submission_types": "online_text_entry"
    }
    
    orchestrator = AssignmentOrchestrator()
    result = await orchestrator.process_assignment(sample_assignment)
    
    print("=== Assignment Processing Demo ===")
    print(f"Assignment: {result['assignment_name']}")
    print(f"Classification: {result['classification']}")
    print(f"Content Preview: {result['ai_generated_content'].get('draft', 'N/A')[:200]}...")
    
    return result

if __name__ == "__main__":
    asyncio.run(demo())
