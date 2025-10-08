import asyncio, random

async def backoff(attempt: int):
    base = min(2 ** attempt, 32)
    await asyncio.sleep(base + random.random())
