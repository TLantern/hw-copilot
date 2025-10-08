#!/usr/bin/env python3
"""
Setup script for OCR dependencies.
This script helps install and configure Tesseract OCR for the HW Copilot API.
"""

import subprocess
import sys
import platform
import os

def run_command(command, description):
    """Run a command and handle errors."""
    print(f"Running: {description}")
    try:
        result = subprocess.run(command, shell=True, check=True, capture_output=True, text=True)
        print(f"✓ {description} completed successfully")
        return True
    except subprocess.CalledProcessError as e:
        print(f"✗ {description} failed: {e.stderr}")
        return False

def check_tesseract():
    """Check if Tesseract is installed and accessible."""
    try:
        result = subprocess.run(['tesseract', '--version'], capture_output=True, text=True)
        if result.returncode == 0:
            print(f"✓ Tesseract is installed: {result.stdout.split()[1]}")
            return True
    except FileNotFoundError:
        pass
    
    print("✗ Tesseract is not installed or not in PATH")
    return False

def install_tesseract():
    """Install Tesseract based on the operating system."""
    system = platform.system().lower()
    
    if system == "darwin":  # macOS
        print("Installing Tesseract on macOS...")
        if not run_command("brew install tesseract", "Installing Tesseract via Homebrew"):
            print("Please install Homebrew first: https://brew.sh/")
            return False
    
    elif system == "linux":
        print("Installing Tesseract on Linux...")
        # Try different package managers
        if not run_command("sudo apt-get update && sudo apt-get install -y tesseract-ocr", "Installing Tesseract via apt"):
            if not run_command("sudo yum install -y tesseract", "Installing Tesseract via yum"):
                print("Please install Tesseract manually for your Linux distribution")
                return False
    
    elif system == "windows":
        print("Installing Tesseract on Windows...")
        print("Please download and install Tesseract from: https://github.com/UB-Mannheim/tesseract/wiki")
        print("Make sure to add Tesseract to your PATH")
        return False
    
    else:
        print(f"Unsupported operating system: {system}")
        return False
    
    return True

def install_python_dependencies():
    """Install Python dependencies for OCR."""
    print("Installing Python OCR dependencies...")
    
    dependencies = [
        "pytesseract>=0.3.10",
        "pillow>=10.0.0", 
        "pdf2image>=1.16.3",
        "pymupdf>=1.23.0",
        "python-multipart>=0.0.6"
    ]
    
    for dep in dependencies:
        if not run_command(f"pip install {dep}", f"Installing {dep}"):
            return False
    
    return True

def test_ocr():
    """Test OCR functionality."""
    print("Testing OCR functionality...")
    
    try:
        import pytesseract
        from PIL import Image
        import numpy as np
        
        # Create a simple test image with text
        from PIL import ImageDraw, ImageFont
        
        # Create a white image
        img = Image.new('RGB', (200, 50), color='white')
        draw = ImageDraw.Draw(img)
        
        # Draw some text
        try:
            # Try to use a default font
            font = ImageFont.load_default()
        except:
            font = None
        
        draw.text((10, 15), "Hello OCR!", fill='black', font=font)
        
        # Test OCR
        text = pytesseract.image_to_string(img)
        print(f"✓ OCR test successful. Extracted text: '{text.strip()}'")
        return True
        
    except Exception as e:
        print(f"✗ OCR test failed: {str(e)}")
        return False

def main():
    """Main setup function."""
    print("HW Copilot OCR Setup")
    print("===================")
    
    # Check if Tesseract is already installed
    if check_tesseract():
        print("Tesseract is already installed!")
    else:
        print("Tesseract not found. Installing...")
        if not install_tesseract():
            print("Failed to install Tesseract. Please install it manually.")
            sys.exit(1)
    
    # Install Python dependencies
    if not install_python_dependencies():
        print("Failed to install Python dependencies.")
        sys.exit(1)
    
    # Test OCR functionality
    if not test_ocr():
        print("OCR test failed. Please check your installation.")
        sys.exit(1)
    
    print("\n✓ OCR setup completed successfully!")
    print("\nNext steps:")
    print("1. Run database migrations: python -m alembic upgrade head")
    print("2. Start the API server: uvicorn app.main:app --reload")
    print("3. Test the OCR endpoints at: http://localhost:8000/docs")

if __name__ == "__main__":
    main()
