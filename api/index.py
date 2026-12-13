"""
Vercel Serverless Function entry point for BriefReady API.
This file is the entry point for Vercel's Python serverless functions.
"""
import os
import sys
from pathlib import Path

# Add backend to path so we can import the app
backend_path = Path(__file__).parent.parent / "backend"
sys.path.insert(0, str(backend_path))

# Set required environment variables for Vercel
os.environ.setdefault("AUTO_CREATE_TABLES", "false")
os.environ.setdefault("RUN_MIGRATIONS", "false")
os.environ.setdefault("UPLOAD_STORAGE_PATH", "/tmp/uploads")
os.environ.setdefault("UPLOAD_STORAGE_BACKEND", "supabase")

from app.main import app

# Vercel expects the app to be exported as `app`
# This is the ASGI application that Vercel will serve
handler = app