import openai
from typing import Dict, List, Any, Optional
from .config import settings

class GPT5MiniClient:
    def __init__(self):
        self.client = openai.OpenAI(api_key=settings.openai_api_key)
        self.model = settings.model_name
        
    async def generate_response(
        self, 
        messages: List[Dict[str, str]], 
        functions: Optional[List[Dict]] = None,
        temperature: float = None
    ) -> Dict[str, Any]:
        """Generate response using GPT-5 Mini with optional function calling"""
        
        kwargs = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature or settings.temperature,
            "max_tokens": settings.max_tokens,
        }
        
        if functions and settings.enable_function_calling:
            kwargs["functions"] = functions
            kwargs["function_call"] = "auto"
            
        try:
            response = self.client.chat.completions.create(**kwargs)
            return {
                "content": response.choices[0].message.content,
                "function_call": response.choices[0].message.function_call,
                "usage": response.usage
            }
        except Exception as e:
            return {"error": str(e)}
    
    async def classify_assignment(self, assignment_data: Dict[str, Any]) -> str:
        """Classify assignment type using GPT-5 Mini"""
        
        prompt = f"""
        Analyze this assignment and classify it into one of these categories:
        - essay: Writing assignments, reflections, reports, papers
        - problem_set: Math problems, worksheets, problem-solving tasks
        - quiz: Multiple choice, true/false, short answer quizzes
        - unknown: Cannot determine from available information
        
        Assignment details:
        Name: {assignment_data.get('name', 'N/A')}
        Instructions: {assignment_data.get('instructions', 'N/A')}
        Submission types: {assignment_data.get('submission_types', 'N/A')}
        
        Respond with only the category name (essay, problem_set, quiz, or unknown).
        """
        
        messages = [{"role": "user", "content": prompt}]
        response = await self.generate_response(messages)
        
        if "error" in response:
            return "unknown"
            
        content = response["content"] or ""
        category = content.strip().lower()
        
        if category in ["essay", "problem_set", "quiz"]:
            return category
        return "unknown"
    
    async def generate_essay_draft(self, assignment_data: Dict[str, Any]) -> Dict[str, Any]:
        """Generate essay draft using GPT-5 Mini"""
        
        prompt = f"""
        You are a helpful AI assistant that writes academic essays in a student's voice.
        Write a draft essay based on the following assignment:
        
        Assignment: {assignment_data.get('name', 'N/A')}
        Instructions: {assignment_data.get('instructions', 'N/A')}
        
        Requirements:
        - Write in a natural, student-like tone
        - Include proper structure (introduction, body paragraphs, conclusion)
        - Use appropriate academic language but not overly formal
        - Include relevant examples and analysis
        - Aim for the expected length based on the assignment
        
        Provide a well-structured draft that addresses the assignment requirements.
        """
        
        messages = [{"role": "user", "content": prompt}]
        response = await self.generate_response(messages, temperature=0.8)
        
        if "error" in response:
            return {"error": response["error"]}
            
        return {
            "draft": response["content"],
            "citations": [],  # TODO: Add citation extraction
            "word_count": len(response["content"].split()) if response["content"] else 0
        }
    
    async def solve_problem_set(self, assignment_data: Dict[str, Any]) -> Dict[str, Any]:
        """Solve problem set using GPT-5 Mini"""
        
        prompt = f"""
        You are a helpful AI assistant that solves academic problems step-by-step.
        Solve the following problem set:
        
        Assignment: {assignment_data.get('name', 'N/A')}
        Instructions: {assignment_data.get('instructions', 'N/A')}
        
        Requirements:
        - Show your work step-by-step
        - Explain your reasoning
        - Provide clear, accurate solutions
        - Use appropriate mathematical notation
        - Double-check your calculations
        
        Provide detailed solutions with explanations.
        """
        
        messages = [{"role": "user", "content": prompt}]
        response = await self.generate_response(messages, temperature=0.3)
        
        if "error" in response:
            return {"error": response["error"]}
            
        return {
            "solutions": response["content"],
            "answers": [],  # TODO: Extract structured answers
            "work_shown": True
        }
