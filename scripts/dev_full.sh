#!/usr/bin/env bash

# HW Copilot Full Stack Development Script
# Starts both frontend (hw-agi) and backend (API with OCR) simultaneously

set -e

echo "🚀 Starting HW Copilot Full Stack Development Environment"
echo "========================================================"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if required tools are installed
check_dependencies() {
    print_status "Checking dependencies..."
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed. Please install Node.js first."
        exit 1
    fi
    
    # Check Python
    if ! command -v python3 &> /dev/null; then
        print_error "Python 3 is not installed. Please install Python 3 first."
        exit 1
    fi
    
    # Check Tesseract
    if ! command -v tesseract &> /dev/null; then
        print_warning "Tesseract OCR is not installed. OCR functionality will not work."
        print_warning "Install with: brew install tesseract (macOS) or apt-get install tesseract-ocr (Ubuntu)"
    else
        print_success "Tesseract OCR found: $(tesseract --version | head -n1)"
    fi
    
    print_success "Dependencies check completed"
}

# Install frontend dependencies
install_frontend_deps() {
    print_status "Installing frontend dependencies..."
    cd hw-agi
    if [ ! -d "node_modules" ]; then
        npm install
        print_success "Frontend dependencies installed"
    else
        print_success "Frontend dependencies already installed"
    fi
    cd ..
}

# Install backend dependencies
install_backend_deps() {
    print_status "Installing backend dependencies..."
    cd apps/api
    if [ ! -d "venv" ]; then
        python3 -m venv venv
        print_success "Python virtual environment created"
    fi
    
    source venv/bin/activate
    pip install -e .
    print_success "Backend dependencies installed"
    cd ../..
}

# Create uploads directory
create_uploads_dir() {
    print_status "Creating uploads directory..."
    mkdir -p apps/api/uploads
    print_success "Uploads directory created"
}

# Function to start backend
start_backend() {
    print_status "Starting backend API server with OCR..."
    cd apps/api
    source venv/bin/activate
    
    # Set environment variables
    export PYTHONPATH="${PYTHONPATH}:$(pwd)/src"
    
    # Start the API server
    uvicorn src.app.main:app --reload --host 0.0.0.0 --port 8000 &
    BACKEND_PID=$!
    echo $BACKEND_PID > ../backend.pid
    
    print_success "Backend API started on http://localhost:8000"
    print_success "OCR API available at http://localhost:8000/ocr/"
    print_success "API Documentation at http://localhost:8000/docs"
    cd ../..
}

# Function to start frontend
start_frontend() {
    print_status "Starting frontend development server..."
    cd hw-agi
    
    # Start the Next.js development server
    npm run dev &
    FRONTEND_PID=$!
    echo $FRONTEND_PID > ../frontend.pid
    
    print_success "Frontend started on http://localhost:3000"
    cd ..
}

# Function to cleanup on exit
cleanup() {
    print_status "Shutting down services..."
    
    # Kill backend if running
    if [ -f backend.pid ]; then
        BACKEND_PID=$(cat backend.pid)
        if kill -0 $BACKEND_PID 2>/dev/null; then
            kill $BACKEND_PID
            print_success "Backend stopped"
        fi
        rm -f backend.pid
    fi
    
    # Kill frontend if running
    if [ -f frontend.pid ]; then
        FRONTEND_PID=$(cat frontend.pid)
        if kill -0 $FRONTEND_PID 2>/dev/null; then
            kill $FRONTEND_PID
            print_success "Frontend stopped"
        fi
        rm -f frontend.pid
    fi
    
    print_success "Cleanup completed"
    exit 0
}

# Set up signal handlers
trap cleanup SIGINT SIGTERM

# Main execution
main() {
    check_dependencies
    install_frontend_deps
    install_backend_deps
    create_uploads_dir
    
    print_status "Starting services..."
    start_backend
    sleep 3  # Give backend time to start
    start_frontend
    
    print_success "🎉 HW Copilot is now running!"
    echo ""
    echo "📱 Frontend: http://localhost:3000"
    echo "🔧 Backend API: http://localhost:8000"
    echo "📚 API Docs: http://localhost:8000/docs"
    echo "🔍 OCR API: http://localhost:8000/ocr/"
    echo ""
    echo "Press Ctrl+C to stop all services"
    
    # Wait for processes
    wait
}

# Run main function
main
