# API

## First run
```bash
pip install -e .
python -m playwright install chromium  # for read-only browser
python -m app.init_db
uvicorn app.main:app --reload
```
In another terminal:
```bash
rq worker hw-pipeline
```
