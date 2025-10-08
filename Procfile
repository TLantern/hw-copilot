# HW Copilot Procfile
# For development and production deployment

# Development mode - starts both frontend and backend
dev: ./scripts/dev_full.sh

# Production mode - backend only (frontend is built and served separately)
web: cd apps/api && uvicorn src.app.main:app --host 0.0.0.0 --port $PORT

# Worker processes (if needed)
worker: cd apps/api && python -m rq worker

# OCR service health check
ocr-health: cd apps/api && python -c "from src.app.services.ocr_service import ocr_service; print('OCR Service Ready!')"
