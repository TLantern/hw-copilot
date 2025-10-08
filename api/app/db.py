from sqlmodel import SQLModel, create_engine
from sqlalchemy.ext.asyncio import create_async_engine, AsyncEngine
from .config import settings

async_engine: AsyncEngine = create_async_engine(settings.database_url, echo=False, future=True)

def get_engine() -> AsyncEngine:
    return async_engine

async def init_db():
    from .models import User, TokenBundle, Course, Assignment, Submission
    async with async_engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
