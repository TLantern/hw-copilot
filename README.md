# HW Copilot (Autonomous Drafting Pipeline with Human Review Gate)

This is a production-grade starter skeleton for your personal homework/study copilot.
It **automates ingest → plan → research → draft → validate**, then forces a **human review/approval gate** before export.
It **never** logs into an LMS or submits graded work.

## Quick start

```bash
# 0) Bring up Postgres + Redis
docker compose -f infra/docker-compose.yml up -d

# 1) Create/activate a Python env (3.11+)
cd apps/api
pip install -e . || pip install -r requirements.txt  # both work with pyproject

# 2) (First time) Initialize DB tables
python -m app.init_db

# 3) Run API
uvicorn app.main:app --reload

# 4) (Optional) Start an RQ worker in another terminal
rq worker hw-pipeline

# 5) Hit the API
curl -X POST http://127.0.0.1:8000/ingest -H "Content-Type: application/json" -d '{
  "course_id": "00000000-0000-0000-0000-000000000000",
  "title": "Sample: Elastic collision problem set",
  "type": "problem_set",
  "instructions": "Solve Q1–Q3 using conservation of momentum and energy.",
  "rubric": {"coverage":["correctness","units","method"],"weight":[0.5,0.2,0.3]}
}'
```

**Services**
- API: FastAPI (apps/api)
- Queue: RQ on Redis
- DB: Postgres (with optional pgvector extension)

**Hard Guardrails**
- Blocks LMS login or form submissions programmatically
- Read-only browser with allowlisted domains

---

## Project layout
- `infra/` — Docker infra
- `apps/api/` — FastAPI service + workers
- `migrations/` — place SQL migrations here (optional)
