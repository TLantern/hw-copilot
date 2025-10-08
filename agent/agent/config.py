import os
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

class AgentSettings(BaseModel):
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    model_name: str = os.getenv("OPENAI_MODEL", "gpt-5-mini")
    temperature: float = float(os.getenv("OPENAI_TEMPERATURE", "0.7"))
    max_tokens: int = int(os.getenv("OPENAI_MAX_TOKENS", "2000"))
    
    # Agent behavior settings
    max_iterations: int = int(os.getenv("AGENT_MAX_ITERATIONS", "5"))
    enable_function_calling: bool = os.getenv("ENABLE_FUNCTION_CALLING", "true").lower() == "true"

settings = AgentSettings()
