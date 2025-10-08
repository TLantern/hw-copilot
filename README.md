# HW Copilot

AI agent that ingests Canvas assignments and drafts solutions with OCR capabilities and human review.

## Features

- **OCR Processing**: Extract text from PDFs and images using Tesseract OCR
- **Canvas Integration**: Connect to Canvas LMS for assignment ingestion
- **AI-Powered Solutions**: Generate homework solutions with AI assistance
- **Human Review**: Built-in review workflow for quality assurance
- **Full-Stack Application**: React frontend with FastAPI backend

## Quickstart

### Option 1: Full Stack Development (Recommended)
```bash
# Start both frontend and backend simultaneously
npm run dev
```

This will:
- Start the Next.js frontend on http://localhost:3000
- Start the FastAPI backend with OCR on http://localhost:8000
- Set up all necessary dependencies automatically

### Option 2: Individual Services
```bash
# Frontend only
npm run dev:frontend

# Backend only  
npm run dev:backend

# Test OCR service
npm run dev:ocr
```

### Option 3: Docker
```bash
# Start all services with Docker
docker-compose up
```

## Setup

1. **Environment Configuration**
   ```bash
   # Copy environment template
   cp .env.example .env
   
   # Fill in Canvas credentials
   # CANVAS_BASE=https://your-school.instructure.com
   # CANVAS_PAT=your_personal_access_token
   ```

2. **Install Dependencies**
   ```bash
   # Install all dependencies
   npm run install:all
   
   # Or install individually
   cd hw-agi && npm install
   cd apps/api && pip install -e .
   ```

3. **OCR Setup** (if not using Docker)
   ```bash
   # macOS
   brew install tesseract
   
   # Ubuntu/Debian
   sudo apt-get install tesseract-ocr
   
   # Test OCR installation
   npm run test:ocr
   ```

## API Endpoints

### Core API
- `GET /health` - Health check
- `GET /docs` - API documentation

### OCR API
- `POST /ocr/upload` - Upload documents for OCR
- `POST /ocr/process/{document_id}` - Process documents
- `GET /ocr/documents/{document_id}` - Get document and results
- `GET /ocr/search/{course_id}` - Search across documents
- `GET /ocr/health` - OCR service health

### Canvas Integration
- `GET /canvas/assignments` - Get Canvas assignments
- `POST /canvas/connect` - Connect to Canvas

## Development

### Project Structure
```
hw-copilot/
├── hw-agi/                 # Next.js frontend
├── apps/api/              # FastAPI backend with OCR
├── agent/                 # AI agent components
├── scripts/               # Development scripts
├── infra/                 # Docker configurations
└── migrations/            # Database migrations
```

### Available Scripts
- `npm run dev` - Start full stack development
- `npm run test:ocr` - Test OCR functionality
- `npm run setup:ocr` - Setup OCR dependencies
- `npm run install:all` - Install all dependencies

### Testing
```bash
# Test OCR functionality
python test_integration.py

# Test API endpoints
curl http://localhost:8000/health
curl http://localhost:8000/ocr/health
```

## Canvas Modes
- **PAT (solo)**: set `CANVAS_PAT`
- **OAuth (multi-user)**: set `CANVAS_CLIENT_ID`, `CANVAS_CLIENT_SECRET`, `CANVAS_REDIRECT_URI`

## Deployment

### Production
```bash
# Build and start production services
docker-compose -f docker-compose.prod.yml up
```

### Heroku
```bash
# Deploy using Procfile
git push heroku main
```

## Troubleshooting

### OCR Issues
- Ensure Tesseract is installed: `tesseract --version`
- Check OCR health: `curl http://localhost:8000/ocr/health`
- Run OCR setup: `npm run setup:ocr`

### API Issues
- Check backend health: `curl http://localhost:8000/health`
- View API docs: http://localhost:8000/docs
- Check logs: `docker-compose logs api`

### Frontend Issues
- Check if running: http://localhost:3000
- Clear cache: `cd hw-agi && rm -rf .next && npm run dev`
